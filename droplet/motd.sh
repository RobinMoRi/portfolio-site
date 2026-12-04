#!/bin/bash
# The login screen of the droplet: a banner and a quick health check.
#
# deploy.sh installs it as /etc/update-motd.d/60-romori. Ubuntu runs those
# scripts as root at every SSH login, for every user. It only reads, and
# should stay fast: a slow script delays every login.

REPO=/root/portfolio-site

# A login screen is always shown in a terminal, so colours are always on.
bold=$'\e[1m'; dim=$'\e[2m'; reset=$'\e[0m'
blue=$'\e[38;5;32m'; green=$'\e[32m'; yellow=$'\e[33m'; red=$'\e[31m'

# colour_for <value> <warn> <bad>: green below warn, yellow below bad, else red.
colour_for() {
  if [ "$1" -ge "$3" ]; then printf '%s' "$red"
  elif [ "$1" -ge "$2" ]; then printf '%s' "$yellow"
  else printf '%s' "$green"; fi
}

# line <label> <text>
line() { printf '  %s%-11s%s %s\n' "$dim" "$1" "$reset" "$2"; }

printf '\n%s' "$blue$bold"
cat <<'BANNER'
                                _      _
 _ __ ___  _ __ ___   ___  _ __(_)  __| | _____   __
| '__/ _ \| '_ ` _ \ / _ \| '__| | / _` |/ _ \ \ / /
| | | (_) | | | | | | (_) | |  | || (_| |  __/\ V /
|_|  \___/|_| |_| |_|\___/|_|  |_(_)__,_|\___| \_/
BANNER
printf '%s\n' "$reset"

# ── The droplet ───────────────────────────────────────────────────────

up="$(uptime -p 2>/dev/null | sed 's/^up //')"
load="$(uptime | sed 's/.*load average: //')"
line "Uptime" "${up:-unknown} ${dim}· load $load (1 vCPU)$reset"

# RAM: "used" as in `free`, total minus available.
read -r _ mem_total _ _ _ _ mem_avail < <(free -m | awk '/^Mem:/')
if [ -n "${mem_total:-}" ] && [ "$mem_total" -gt 0 ]; then
  mem_used=$((mem_total - mem_avail)); mem_pct=$((mem_used * 100 / mem_total))
  line "RAM" "$(colour_for "$mem_pct" 80 90)$mem_pct%$reset ${dim}· $mem_used of $mem_total MB$reset"
fi

read -r _ swap_total swap_used _ < <(free -m | awk '/^Swap:/')
if [ -z "${swap_total:-}" ] || [ "$swap_total" -eq 0 ]; then
  line "Swap" "${red}off$reset ${dim}· turn it on: swapon /swapfile$reset"
else
  swap_pct=$((swap_used * 100 / swap_total))
  line "Swap" "$(colour_for "$swap_pct" 25 50)$swap_pct%$reset ${dim}· $swap_used of $swap_total MB$reset"
fi

read -r disk_size disk_used disk_pct < <(df -h --output=size,used,pcent / | tail -1)
disk_num="${disk_pct%\%}"
line "Disk (/)" "$(colour_for "${disk_num:-0}" 70 85)$disk_pct$reset ${dim}· $disk_used of $disk_size$reset"

if [ -f /var/run/reboot-required ]; then
  line "Reboot" "${yellow}needed$reset ${dim}· updates are waiting for a restart: reboot$reset"
fi

# ── Containers ────────────────────────────────────────────────────────

if command -v docker >/dev/null 2>&1; then
  running="$(docker ps -q 2>/dev/null | wc -l | tr -d ' ')"
  stopped="$(docker ps -q --filter status=exited --filter status=dead 2>/dev/null | wc -l | tr -d ' ')"
  if [ "${stopped:-0}" -gt 0 ]; then
    summary="${green}$running running$reset, ${red}$stopped stopped$reset ${dim}· docker ps -a$reset"
  else
    summary="${green}$running running$reset"
  fi
  line "Containers" "$summary"
  docker ps -a --format '{{.Names}}\t{{.Status}}' 2>/dev/null | sort | while IFS=$'\t' read -r name status; do
    case "$status" in
      Up*"(unhealthy)"*) mark="${yellow}●${reset}" ;;
      Up*) mark="${green}●${reset}" ;;
      *) mark="${red}●${reset}" ;;
    esac
    printf '  %-11s %s %-32s %s%s%s\n' "" "$mark" "$name" "$dim" "$status" "$reset"
  done
fi

# ── The site ──────────────────────────────────────────────────────────

if [ -d "$REPO/.git" ]; then
  deployed="$(git -C "$REPO" log -1 --format='%s %C(dim)· %cr%C(reset)' --color=always 2>/dev/null)"
  [ -n "$deployed" ] && line "Deployed" "$deployed"
fi
line "Monitoring" "${dim}PostHog → Dashboards → Droplet & containers$reset"
line "Shortcuts" "${dim}dhelp for Docker shortcuts: dps, dstats, dlogs api$reset"
echo
