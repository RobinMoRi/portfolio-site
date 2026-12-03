# Portfolio site for Robin Moreno Rinding

This portfolio site is built using the following languages and tools:

### Frontend

- Nextjs
- Typescript
- Prismic
- Github/discord api integrations
- Shadcn and Tailwind
- Zustand

### Backend

- Python
- Fast API
- Pydantic

### Deployment and dev-environment

- Docker, Dockerhub
- Github workflows
- Hosted at Digital Ocean, DNS at Cloudflare
- Caddy as ingress, with automatic HTTPS

## Ingress (Caddy)

The `caddy` service in `docker-compose.yml` receives all traffic on ports 80 and 443 and routes it by host name. The routes are in `caddy/Caddyfile`.

Caddy gets and renews every certificate by itself:

- **romori.dev hosts:** these sit behind the Cloudflare proxy, so Caddy uses the DNS challenge with a Cloudflare API token.
- **Wedding site:** its domain points straight at the droplet, so Caddy uses the normal HTTP challenge.

The server needs `/etc/secrets/caddy.env` with one line:

```sh
CLOUDFLARE_API_TOKEN=<token with Zone → DNS → Edit for romori.dev>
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
