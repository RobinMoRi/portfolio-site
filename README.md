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

## CV

The API generates the CV as a PDF from the content in Prismic, at `/api/v1/cv.pdf`. "Download CV" on the site and the terminal's `cv` command link there.

- **Content:** jobs, degrees and projects are shared with the site. Each has a **CV** tab in Prismic for formal wording, which falls back to the site text. What only the CV has, such as the summary and the skills table, is in the `cv` document.
- **Layout:** `api/cv/template/cv.typ`, a [Typst](https://typst.app) redrawing of the Awesome-CV LaTeX template. Typst comes as a Python package, so the API needs nothing else installed. The fonts are bundled in `api/cv/fonts`.
- **Updates:** the API checks Prismic once a minute and rebuilds the PDF after a publish.
- **Length:** two pages if possible, three at most. Preview the CV and check its length with:

  ```sh
  cd api
  uv run --no-project --python 3.11 --with-requirements requirements.txt python -m cv build --out cv.pdf
  ```

  Add `--ref <ref>` and set `PRISMIC_ACCESS_TOKEN` to preview a release before publishing it.

Agents: see `.claude/skills/prismic-content`.

## Automatic deploy

Every push to master builds the images, pushes them to Docker Hub, and then deploys them. The `deploy` job logs in to the droplet over SSH and runs `scripts/deploy.sh`, which:

1. Pulls master.
2. Pulls the new images.
3. Restarts the changed containers.
4. Reloads Caddy.

To deploy without a push, run the workflow from the Actions tab.

### Set it up

GitHub logs in as `github-deploy`, a user with no rights of its own. Its key can run one command, `sudo /usr/local/bin/portfolio-deploy`, which runs `scripts/deploy.sh` as root.

1. On the droplet, as root, create the user and the command it may run. Use the repository's path on the droplet:

   ```sh
   adduser --system --group --home /home/github-deploy --shell /bin/sh github-deploy
   printf '#!/bin/sh\nexec /bin/sh <repo path>/scripts/deploy.sh\n' > /usr/local/bin/portfolio-deploy
   chmod 755 /usr/local/bin/portfolio-deploy
   echo 'github-deploy ALL=(root) NOPASSWD: /usr/local/bin/portfolio-deploy' > /etc/sudoers.d/github-deploy
   chmod 440 /etc/sudoers.d/github-deploy
   visudo -c
   ```

2. Make a key that can run only that command:

   ```sh
   ssh-keygen -t ed25519 -N "" -C github-deploy -f /root/github-deploy
   mkdir -p /home/github-deploy/.ssh
   echo "command=\"sudo /usr/local/bin/portfolio-deploy\",restrict $(cat /root/github-deploy.pub)" > /home/github-deploy/.ssh/authorized_keys
   chown -R github-deploy:github-deploy /home/github-deploy/.ssh
   chmod 700 /home/github-deploy/.ssh
   chmod 600 /home/github-deploy/.ssh/authorized_keys
   ```

3. In GitHub, go to Settings → Secrets and variables → Actions and add these secrets:

   | Secret | Value |
   | --- | --- |
   | `DEPLOY_HOST` | The droplet's IP address. Not romori.dev: Cloudflare doesn't pass SSH through. |
   | `DEPLOY_USER` | `github-deploy` |
   | `DEPLOY_SSH_KEY` | The output of `cat /root/github-deploy`, the private key, including the BEGIN and END lines. |
   | `DEPLOY_KNOWN_HOSTS` | The line starting with the IP from `ssh-keyscan -t ed25519 <droplet IP>`, run from your own computer. |

4. Delete the key from the droplet: `rm /root/github-deploy /root/github-deploy.pub`.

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
