#!/bin/sh
# Updates the site on the droplet: the compose file and Caddy routes from
# master, then the latest images from Docker Hub.
#
# GitHub Actions runs this over SSH after it has pushed new images. The deploy
# key in authorized_keys can run nothing but this script (see README).
set -eu

cd "$(dirname "$0")/.."

# The repository is public, so pull over HTTPS: the droplet needs no GitHub key.
git pull --ff-only https://github.com/RobinMoRi/portfolio-site.git master

docker compose pull
docker compose up -d

# Caddy's routes are mounted from the repository, so a changed Caddyfile
# takes effect only after a reload.
docker compose exec -T -w /etc/caddy caddy caddy reload

# The collector reads its config only at start, and the config is mounted
# from the repository too.
docker compose restart otel-collector

# Remove the images the new ones replaced.
docker image prune -f
