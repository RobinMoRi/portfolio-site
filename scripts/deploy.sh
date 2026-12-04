#!/bin/sh
# Updates the site on the droplet: the compose file and Caddy routes from
# master, then the latest images from Docker Hub.
#
# GitHub Actions runs this over SSH after it has pushed new images. The deploy
# key in authorized_keys can run nothing but this script (see README).
set -eu

cd "$(dirname "$0")/.."
script="$(pwd)/scripts/deploy.sh"

# The repository is public, so pull over HTTPS: the droplet needs no GitHub key.
git pull --ff-only https://github.com/RobinMoRi/portfolio-site.git master

# The pull may have changed this script, but the shell keeps running the copy
# it started with, so new steps would only run on the next deploy. Start again
# once, with the version just pulled.
if [ -z "${DEPLOY_RESTARTED:-}" ]; then
  DEPLOY_RESTARTED=1 exec sh "$script" "$@"
fi

docker compose pull
docker compose up -d

# Caddy's routes are mounted from the repository, so a changed Caddyfile
# takes effect only after a reload.
docker compose exec -T -w /etc/caddy caddy caddy reload

# The collector reads its config only at start, and the config is mounted
# from the repository too.
docker compose restart otel-collector

# Volume sizes every 15 minutes, run as root, which reading /var/lib/docker
# needs (see scripts/volume-metrics.sh). Its output goes to the system log:
# journalctl -t volume-metrics.
printf '*/15 * * * * root %s/scripts/volume-metrics.sh 2>&1 | logger -t volume-metrics\n' "$(pwd)" \
  > /etc/cron.d/portfolio-volume-metrics
chmod 644 /etc/cron.d/portfolio-volume-metrics

# The login screen and the shell prompt, for every user (see droplet/).
install -m 755 droplet/motd.sh /etc/update-motd.d/60-romori
install -m 644 droplet/prompt.sh /etc/portfolio-prompt.sh
grep -q portfolio-prompt /etc/bash.bashrc ||
  printf '\n# romori.dev prompt, added by portfolio-site/scripts/deploy.sh\n[ -f /etc/portfolio-prompt.sh ] && . /etc/portfolio-prompt.sh\n' \
    >> /etc/bash.bashrc
# Docker shortcuts such as dps and dlogs (see droplet/docker.sh; type dhelp).
install -m 644 droplet/docker.sh /etc/portfolio-docker.sh
grep -q portfolio-docker /etc/bash.bashrc ||
  printf '[ -f /etc/portfolio-docker.sh ] && . /etc/portfolio-docker.sh\n' >> /etc/bash.bashrc
# Ubuntu's own login text (help links and news) would push the status off screen.
chmod -x /etc/update-motd.d/10-help-text /etc/update-motd.d/50-motd-news 2>/dev/null || true

# Remove the images the new ones replaced.
docker image prune -f
