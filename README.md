[![romori.dev](https://romori.dev/opengraph-image)](https://romori.dev)

# romori.dev

[![Deploy](https://github.com/RobinMoRi/portfolio-site/actions/workflows/deploy.yml/badge.svg)](https://github.com/RobinMoRi/portfolio-site/actions/workflows/deploy.yml)
[![Uptime](https://github.com/RobinMoRi/portfolio-site/actions/workflows/uptime.yml/badge.svg)](https://github.com/RobinMoRi/portfolio-site/actions/workflows/uptime.yml)

Robin Moreno Rinding's portfolio, built as a Linux desktop in the browser: windows, a terminal, a live chat, a drone game and a CV generated from the same content. The banner above is the picture the site shows when a link to it is shared; it's drawn by `portfolio-frontend/app/opengraph-image.tsx`.

## How it fits together

| Folder | What it is |
|---|---|
| `portfolio-frontend/` | The site: Next.js 16, React 19, TypeScript and Tailwind CSS 4. All text comes from Prismic. See [its README](portfolio-frontend/README.md) for content and the terminal. |
| `api/` | The API: Python, FastAPI and Pydantic. Serves the chat (through Discord), the GitHub repositories, the CV as a PDF and the site's own events. |
| `caddy/` | The routes of Caddy, which receives all traffic and handles HTTPS. |
| `monitoring/` | The OpenTelemetry Collector's config, for droplet and container metrics. |
| `droplet/` | The droplet's login screen, prompt and Docker shortcuts. |
| `scripts/` | The deploy script and the volume-size job. |
| `docker-compose.yml` | Everything that runs on the droplet. |

Both apps run in Docker on a DigitalOcean droplet, with DNS at Cloudflare. GitHub Actions builds the images, pushes them to Docker Hub and deploys them. PostHog gets the analytics, errors, logs and metrics.

The site uses [shadcn/ui](https://ui.shadcn.com) components, added with `npx shadcn add <name>` into `components/ui`. So far it uses only Kbd, the keycaps in the drone game.

## Run it locally

1. Put the API's secrets in `api/.env`. The chat needs `DISCORD_AUTH_TOKEN`, `DISCORD_BOT_ID` and `DISCORD_CHANNEL_ID`, and the `repos` command needs `VITE_GITHUB_API_TOKEN`. `DOCS_USERNAME` and `DOCS_PASSWORD` are the login for the API docs. `POSTHOG_KEY` (analytics) and `PRISMIC_ACCESS_TOKEN` (CV previews of unpublished content) are optional.
2. Start the site, the API and Redis:

   ```sh
   docker compose -f docker-compose.local.yml up
   ```

3. Open <http://localhost:8000>. The API is on <http://localhost:8080>, and only accepts browser requests from the site's address.

To run only the site, without Docker, see [portfolio-frontend/README.md](portfolio-frontend/README.md).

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

## Live chat

The chat on the site is a Discord thread per visitor. Robin's replies reach the visitor right away:

1. **Discord → API:** `api/gateway.py` keeps a websocket open to Discord's Gateway and gets every new message.
2. **API → browser:** `api/live.py` pushes each message to the browsers that have that conversation open, as Server-Sent Events from `/api/v1/discord/thread/stream`. Meta messages, which hold the visitor's details, are never sent.
3. **Typing and receipts:** the Messages window shows three dots while Robin types in Discord. The visitor's newest message shows Sending, Sent, Delivered (it's in the Discord thread) or Seen. Discord doesn't tell bots when a message is read, so Seen means Robin typed or replied after it.
4. **Fallback:** while the push is down, the browser polls every 5 seconds. While it's up, it polls once a minute as a safety net, and it fetches the conversation again after a reconnect.

The bot needs the **Message Content** intent, under Bot → Privileged Gateway Intents in the Discord Developer Portal. Without it, the API logs an error and the chat polls.

The open streams are kept in memory, so the API must run as a single process.

## Analytics (PostHog)

Both the site and the API send to the same PostHog project in the EU cloud. Neither sets cookies or keeps personal profiles.

- **Site, in the browser:** page views, clicks, and events such as `terminal_command` and `easter_egg_found`. Error tracking gets uncaught JavaScript errors, and the errors the site handles itself, such as the chat failing to send (at most once a minute per feature, and not the visitor's own mistakes).
- **Site, on the server:** errors while a page is built or refreshed, such as Prismic failing, go to Error tracking. Warnings such as a failed place lookup go to Logs.
- **Site setup:** it's on when the GitHub repository variable `POSTHOG_KEY` is set; CI builds it into the site. See `portfolio-frontend/README.md`.
- **API:**
  - **Error tracking:** unexpected errors, such as Discord or GitHub failing.
  - **Logs:** the API's and Uvicorn's logs, over OpenTelemetry, without query strings or client addresses.
  - **Metrics:** request counts and durations per route and status code, over OpenTelemetry.
  - **Events:** `chat_thread_created`, `chat_message_relayed`, `chat_logged_in` and `github_repos_loaded`.
  - **Setup:** it's on when `POSTHOG_KEY=phc_…` is in `/etc/secrets/portfolio.env` on the server.
- **Privacy:** nothing sent contains names, emails, message text or login IDs.

### Droplet and container metrics

An OpenTelemetry Collector (`otel-collector` in `docker-compose.yml`, config in `monitoring/otel-collector.yaml`) sends these to PostHog Metrics once a minute, under the service name `portfolio-vm`:

- **Per container:** CPU (`container.cpu.usage.total`, CPU time in nanoseconds; its rate divided by 10,000,000 is the % that `docker stats` shows. `container.cpu.utilization` reads far too low, so don't use it), memory (`container.memory.usage.total`, `container.memory.percent`), network and disk traffic, restarts and uptime. Filter or group by `container.name`.
- **Droplet:** CPU (`system.cpu.utilization`), memory (`system.memory.usage`, `system.memory.utilization`), swap (`system.paging.usage`, `system.paging.utilization`), load (`system.cpu.load_average.1m`), disk space per filesystem (`system.filesystem.usage`, `system.filesystem.utilization`) and disk I/O per device (`system.disk.io`, `system.disk.operations`).
- **Volumes:** `docker.volume.size` in bytes, per `volume.name`: each Docker volume. `scripts/volume-metrics.sh` measures them every 15 minutes as root, because only root can read `/var/lib/docker`, and sends them to the collector on `127.0.0.1:4318`. The deploy installs its cron entry (`/etc/cron.d/portfolio-volume-metrics`); its output is in `journalctl -t volume-metrics`.
- **Memory leaks:** a container whose memory keeps climbing over days in `container.memory.usage.total`.
- **Docker access:** the collector reads container stats through `docker-proxy`, which allows only read requests, on a network of its own.
- **Setup:** put the same `POSTHOG_KEY=phc_…` in `/etc/secrets/metrics.env` on the server. The collector gets only that file, not `portfolio.env` with the other tokens. The deploy restarts the collector, so config changes take effect on the next deploy.

### Uptime

`.github/workflows/uptime.yml` checks every 10 minutes that romori.dev and the API answer. A failed run emails you. The containers restart on their own after a crash or a reboot (`restart: unless-stopped`).

## Automatic deploy

Every push to master builds the images it changed, pushes them to Docker Hub, and then deploys:

- **Images:** an image is built only when its folder changed: `portfolio-frontend/`, `api/` or `caddy/`. A push that changes only other files, such as `droplet/` or `docker-compose.yml`, builds nothing and still deploys.
- **Skipped:** a push that changes only Markdown files, `.claude/` or the uptime workflow starts no run at all.
- **Everything:** a manual run from the Actions tab, and a run every Monday at 04:00 UTC, build every image. The weekly run brings in the base images' security fixes. To rebuild an image after a failed build, rerun the failed run.

The `deploy` job logs in to the droplet over SSH and runs `scripts/deploy.sh`, which:

1. Pulls master.
2. Pulls the new images.
3. Restarts the changed containers.
4. Reloads Caddy.
5. Restarts the metrics collector, so it reads its config again.
6. Installs the volume-size cron job, the login screen and the shell prompt.

To deploy without a push, run the workflow from the Actions tab.

### Login screen and prompt on the droplet

Every SSH login, for root and every other user, shows `droplet/motd.sh`: a romori.dev banner, then uptime and load, RAM, swap, disk, whether a reboot is waiting, each container and its status, and the commit last deployed. Values turn yellow and then red as they get worse (RAM at 80% and 90%, swap at 25% and 50%, disk at 70% and 85%), and a stopped container shows a red dot.

`droplet/prompt.sh` sets the prompt for every user: a blue PROD badge, the user, host, folder and git branch, and the exit code of a failed command. As root it adds a red ROOT badge, shows the name in red and ends with `#`.

`droplet/docker.sh` adds Docker shortcuts for every user; `dhelp` lists them. A container name can be any unique part of it (`api`, `redis`, `caddy`):

| Shortcut | Does |
|---|---|
| `dps` | every container with a coloured status dot, its image and ports |
| `dstats` | CPU, memory, network and disk per container, busiest memory first |
| `dlogs <name> [lines]` | follows the logs, with errors in red and warnings in yellow |
| `dsh <name>` | opens a shell inside the container |
| `drestart <name>` | restarts the container |
| `dimages` | images by size, unused ones marked |
| `ddisk` | space used by images, containers and volumes |
| `dc <command>` | `docker compose` for the site from any folder |

The deploy installs them as `/etc/update-motd.d/60-romori`, `/etc/portfolio-prompt.sh` and `/etc/portfolio-docker.sh`, adds lines to `/etc/bash.bashrc` that load the prompt and the shortcuts, and turns off Ubuntu's own help and news text at login. To see the login screen without logging in again, run `run-parts /etc/update-motd.d/`.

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
