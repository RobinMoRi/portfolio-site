# Portfolio site for Robin Moreno Rinding

This portfolio site is built using the following languages and tools:

### Frontend

- Next.js 16 and React 19
- TypeScript
- Prismic for all content
- Tailwind CSS 4
- PostHog for analytics
- GitHub and Discord integrations through the API

See [portfolio-frontend/README.md](portfolio-frontend/README.md) for how to update content and how the terminal works.

### Backend

- Python
- Fast API
- Pydantic

### Deployment and dev-environment

- Docker, Dockerhub
- Github workflows
- Hosted at Digital Ocean, DNS at Cloudflare
- Caddy as ingress, with automatic HTTPS

## Automatic deploy

Every push to master builds the images, pushes them to Docker Hub, and then deploys them. The `deploy` job logs in to the droplet over SSH and runs `scripts/deploy.sh`, which:

1. Pulls master.
2. Pulls the new images.
3. Restarts the changed containers.
4. Reloads Caddy.

To deploy without a push, run the workflow from the Actions tab.

### Set it up

1. On the droplet, make a key for GitHub:

   ```sh
   ssh-keygen -t ed25519 -N "" -C github-deploy -f ~/github-deploy
   ```

2. Allow the key to run the deploy script and nothing else. Add this line to `~/.ssh/authorized_keys`, with the repository's path on the droplet and the contents of `~/github-deploy.pub`:

   ```
   command="/path/to/portfolio-site/scripts/deploy.sh",restrict ssh-ed25519 AAAA… github-deploy
   ```

3. In GitHub, go to Settings → Secrets and variables → Actions and add these secrets:

   | Secret | Value |
   | --- | --- |
   | `DEPLOY_HOST` | The droplet's IP address. Not romori.dev: Cloudflare doesn't pass SSH through. |
   | `DEPLOY_USER` | The user that owns the repository on the droplet and can run `docker`. |
   | `DEPLOY_SSH_KEY` | The contents of `~/github-deploy`, the private key. |
   | `DEPLOY_KNOWN_HOSTS` | The output of `ssh-keyscan -t ed25519 <droplet IP>`, run from your own computer. |

4. Delete the private key from the droplet: `rm ~/github-deploy`.

## Ingress (Caddy)

The `caddy` service in `docker-compose.yml` receives all traffic on ports 80 and 443 and routes it by host name. The routes are in `caddy/Caddyfile`.

Caddy gets and renews every certificate by itself. The romori.dev hosts sit behind the Cloudflare proxy, so Caddy uses the DNS challenge with a Cloudflare API token.

The server needs `/etc/secrets/caddy.env` with one line:

```sh
CLOUDFLARE_API_TOKEN=<token for romori.dev with DNS Edit and Zone Read>
```

Cloudflare's SSL/TLS mode for romori.dev must be **Full (strict)**. With Flexible, Cloudflare talks HTTP to Caddy, Caddy redirects to HTTPS, and visitors get a redirect loop.

### Change the routes

1. Edit `caddy/Caddyfile` and merge it.
2. On the server, run `git pull`, then:

   ```sh
   docker compose exec -w /etc/caddy caddy caddy reload
   ```

### Check certificates

```sh
docker compose logs caddy | grep -i certificate
```

Certificates live in the `caddy_data` volume. Keep that volume, or Caddy has to request every certificate again.

My portfolio can be found here: [romori.dev](https://romori.dev/)
