# shellcheck shell=bash
# Short, readable Docker commands for the droplet, for every user. Type
# `dhelp` for the list. Container names can be shortened to any unique part:
# `dlogs api` means portfolio-site-api-prod-1.
#
# deploy.sh copies this to /etc/portfolio-docker.sh and /etc/bash.bashrc
# loads it.

# Only interactive shells need them.
[ -n "${PS1:-}" ] || return 0

__DOCKER_PROJECT=/root/portfolio-site

# Colours only when printing to a terminal, so piping stays clean.
__dcolours() {
  if [ -t 1 ]; then
    c_reset=$'\e[0m' c_dim=$'\e[2m' c_bold=$'\e[1m'
    c_green=$'\e[32m' c_yellow=$'\e[33m' c_red=$'\e[31m' c_blue=$'\e[38;5;32m'
  else
    c_reset='' c_dim='' c_bold='' c_green='' c_yellow='' c_red='' c_blue=''
  fi
}

# __dfind <part of a name>: the one container whose name contains it.
__dfind() {
  local matches
  if [ -z "${1:-}" ]; then
    echo "Which container? For example: ${FUNCNAME[1]} api" >&2
    return 1
  fi
  if docker inspect --type container "$1" >/dev/null 2>&1; then
    echo "$1"
    return
  fi
  matches="$(docker ps -a --format '{{.Names}}' | grep -i -- "$1")"
  case "$(printf '%s' "$matches" | grep -c .)" in
    0) echo "No container matches '$1'. See dps." >&2; return 1 ;;
    1) echo "$matches" ;;
    *) printf "'%s' matches more than one container:\n%s\n" "$1" "$matches" >&2; return 1 ;;
  esac
}

# dps: every container with a coloured dot, its status, image and ports.
dps() {
  __dcolours
  docker ps -a --format '{{.Names}}\t{{.State}}\t{{.Status}}\t{{.Image}}\t{{.Ports}}' | sort |
    awk -F'\t' -v g="$c_green" -v y="$c_yellow" -v r="$c_red" -v d="$c_dim" -v b="$c_bold" -v z="$c_reset" '
      BEGIN { printf "%s  %-32s %-28s %s%s\n", b, "CONTAINER", "STATUS", "IMAGE", z }
      {
        dot = r
        if ($2 == "running") dot = ($3 ~ /unhealthy|starting/) ? y : g
        # Docker lists each published port for IPv4 and IPv6; show it once.
        ports = ""; split($5, list, ", "); delete seen
        for (i = 1; i in list; i++) {
          p = list[i]; gsub(/0\.0\.0\.0:|\[::\]:/, "", p)
          if (!(p in seen)) { seen[p] = 1; ports = ports (ports == "" ? "" : ", ") p }
        }
        printf "%s●%s %-32s %-28s %s%s%s%s\n", dot, z, $1, $3, d, $4, (ports != "" ? "  " ports : ""), z
      }'
}

# dstats: CPU, memory, network and disk per container, busiest memory first.
dstats() {
  __dcolours
  docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.NetIO}}\t{{.BlockIO}}' |
    sort -t$'\t' -k4 -rn |
    awk -F'\t' -v g="$c_green" -v y="$c_yellow" -v r="$c_red" -v d="$c_dim" -v b="$c_bold" -v z="$c_reset" '
      function shade(p, warn, bad) { p += 0; return p >= bad ? r : (p >= warn ? y : g) }
      BEGIN { printf "%s%-32s %7s  %-22s %6s  %-20s %s%s\n", b, "CONTAINER", "CPU", "MEMORY", "MEM", "NET IN / OUT", "DISK READ / WRITE", z }
      { printf "%-32s %s%7s%s  %-22s %s%6s%s  %s%-20s %s%s\n", $1, shade($2, 50, 80), $2, z, $3, shade($4, 70, 90), $4, z, d, $5, $6, z }'
}

# dlogs <container> [lines]: follow its logs; errors in red, warnings in yellow.
dlogs() {
  local name
  name="$(__dfind "${1:-}")" || return
  __dcolours
  echo "${c_dim}Following $name, last ${2:-100} lines. Ctrl+C to stop.${c_reset}"
  docker logs --follow --tail "${2:-100}" --timestamps "$name" 2>&1 |
    awk -v y="$c_yellow" -v r="$c_red" -v d="$c_dim" -v z="$c_reset" '
      {
        ts = substr($0, 1, 19); rest = substr($0, 32)
        colour = ""
        if (tolower(rest) ~ /error|exception|traceback|fatal|panic/) colour = r
        else if (tolower(rest) ~ /warn/) colour = y
        printf "%s%s%s %s%s%s\n", d, ts, z, colour, rest, (colour != "" ? z : "")
        fflush()
      }'
}

# dsh <container>: a shell inside it.
dsh() {
  local name
  name="$(__dfind "${1:-}")" || return
  docker exec -it "$name" sh -c 'command -v bash >/dev/null && exec bash || exec sh'
}

# drestart <container>: restart it and show its status.
drestart() {
  local name
  name="$(__dfind "${1:-}")" || return
  docker restart "$name" >/dev/null && dps
}

# dimages: images, biggest first, with the ones no container uses marked.
dimages() {
  __dcolours
  local used
  used="$(docker ps -a --format '{{.Image}}' | sort -u)"
  # The list has newlines, which awk -v doesn't accept, so it goes through the environment.
  docker images --format '{{.Repository}}:{{.Tag}}\t{{.Size}}\t{{.CreatedSince}}' |
    USED="$used" awk -F'\t' -v d="$c_dim" -v y="$c_yellow" -v b="$c_bold" -v z="$c_reset" '
      function bytes(s) { n = s + 0; if (s ~ /GB$/) n *= 1000; if (s ~ /kB$/) n /= 1000; return n }
      BEGIN { split(ENVIRON["USED"], u, "\n"); for (i in u) inuse[u[i]] = 1
              printf "%s%-52s %9s  %-16s%s\n", b, "IMAGE", "SIZE", "CREATED", z }
      { line[NR] = $0; size[NR] = bytes($2) }
      END {
        for (i = 1; i <= NR; i++) order[i] = i
        for (i = 1; i <= NR; i++) for (j = i + 1; j <= NR; j++) if (size[order[j]] > size[order[i]]) { t = order[i]; order[i] = order[j]; order[j] = t }
        for (k = 1; k <= NR; k++) {
          split(line[order[k]], f, "\t")
          note = (f[1] in inuse) ? "" : y "  unused: docker image prune -a" z
          printf "%-52s %9s  %s%-16s%s%s\n", f[1], f[2], d, f[3], z, note
        }
      }'
}

# ddisk: how much space images, containers, volumes and build cache take.
ddisk() { docker system df; }

# dc <command>: docker compose for the site, from any folder.
dc() { docker compose --project-directory "$__DOCKER_PROJECT" "$@"; }

dhelp() {
  __dcolours
  cat <<EOF
${c_bold}Docker shortcuts${c_reset} ${c_dim}(container names can be any unique part: api, redis, caddy)${c_reset}
  ${c_blue}dps${c_reset}                    every container, its status, image and ports
  ${c_blue}dstats${c_reset}                 CPU, memory, network and disk per container
  ${c_blue}dlogs${c_reset} <name> [lines]   follow logs, errors in red ${c_dim}(dlogs api 300)${c_reset}
  ${c_blue}dsh${c_reset} <name>             open a shell inside a container
  ${c_blue}drestart${c_reset} <name>        restart a container
  ${c_blue}dimages${c_reset}                images by size, unused ones marked
  ${c_blue}ddisk${c_reset}                  space used by images, containers and volumes
  ${c_blue}dc${c_reset} <command>           docker compose for the site from any folder ${c_dim}(dc ps, dc pull)${c_reset}
EOF
}
