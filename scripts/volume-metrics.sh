#!/bin/sh
# Sends the size of each Docker volume, and of Redis's data folder, to
# PostHog Metrics as docker.volume.size, grouped by volume.name.
#
# Runs as root every 15 minutes from cron (deploy.sh installs the entry):
# only root can read /var/lib/docker. It sends the sizes to the local
# OpenTelemetry Collector, which passes them on to PostHog, so this script
# needs no PostHog key and nothing leaves the droplet but the numbers.
set -eu

cd "$(dirname "$0")/.."

# The collector listens here only on the droplet itself (see docker-compose.yml).
ENDPOINT="${VOLUME_METRICS_ENDPOINT:-http://127.0.0.1:4318/v1/metrics}"

now="$(date +%s)000000000"
points=""

# add <name> <bytes>: one data point for one volume.
add() {
  point="{\"asInt\":\"$2\",\"timeUnixNano\":\"$now\",\"attributes\":[{\"key\":\"volume.name\",\"value\":{\"stringValue\":\"$1\"}}]}"
  points="${points:+$points,}$point"
}

# Named and anonymous volumes. Docker allows only [a-zA-Z0-9_.-] in their
# names, so they are safe to put in the JSON as they are.
for volume in $(docker volume ls -q); do
  path="$(docker volume inspect -f '{{.Mountpoint}}' "$volume")"
  add "$volume" "$(du -sb "$path" | cut -f1)"
done

# Redis keeps its data in a folder of the repository, not a volume.
if [ -d backend/redis/data ]; then
  add "redis-data" "$(du -sb backend/redis/data | cut -f1)"
fi

[ -n "$points" ] || exit 0

body="{\"resourceMetrics\":[{\"resource\":{\"attributes\":[{\"key\":\"service.name\",\"value\":{\"stringValue\":\"portfolio-vm\"}}]},\"scopeMetrics\":[{\"scope\":{\"name\":\"volume-metrics\"},\"metrics\":[{\"name\":\"docker.volume.size\",\"unit\":\"By\",\"gauge\":{\"dataPoints\":[$points]}}]}]}]}"

curl -fsS --max-time 20 -X POST -H 'Content-Type: application/json' --data "$body" "$ENDPOINT" >/dev/null
