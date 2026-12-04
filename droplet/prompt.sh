# shellcheck shell=bash
# The droplet's shell prompt, for every user:
#
#    PROD   ROOT  root@portfolio ~/portfolio-site (master) #    as root
#    PROD  robin@portfolio ~ $                                  everyone else
#
# PROD is a blue badge, so this terminal is never mistaken for a laptop. As
# root, a red ROOT badge, a red name and # make it impossible to miss. A
# failed command shows its exit code before the prompt sign.
#
# deploy.sh copies this to /etc/portfolio-prompt.sh and /etc/bash.bashrc
# loads it. It sets PS1 just before each prompt, so it wins over the PS1
# that each user's own ~/.bashrc sets.

# Only interactive shells have a prompt.
[ -n "${PS1:-}" ] || return 0

__portfolio_prompt() {
  local status=$?
  local reset='\[\e[0m\]' dim='\[\e[2m\]' bold='\[\e[1m\]'
  local blue='\[\e[38;5;32m\]' green='\[\e[32m\]' red='\[\e[31m\]' yellow='\[\e[33m\]'
  local prod='\[\e[1;97;44m\] PROD \[\e[0m\] '
  local who sign branch="" failed=""

  if [ "${EUID:-$(id -u)}" -eq 0 ]; then
    who='\[\e[1;97;41m\] ROOT \[\e[0m\] '"$bold$red"'\u'"$reset"
    sign="$bold$red#$reset"
  else
    who="$green"'\u'"$reset"
    sign='$'
  fi

  # The git branch of the current folder, read from .git/HEAD so the prompt
  # never waits for git.
  local dir="$PWD" head gitdir
  while [ -n "$dir" ]; do
    gitdir="$dir/.git"
    # In a worktree, .git is a file that points to the real git folder.
    if [ -f "$gitdir" ]; then
      read -r gitdir < "$gitdir"
      gitdir="${gitdir#gitdir: }"
    fi
    if [ -f "$gitdir/HEAD" ]; then
      read -r head < "$gitdir/HEAD"
      case "$head" in
        "ref: refs/heads/"*) head="${head#ref: refs/heads/}" ;;
        *) head="${head:0:7}" ;;
      esac
      branch=" $yellow($head)$reset"
      break
    fi
    dir="${dir%/*}"
  done

  [ "$status" -ne 0 ] && failed="${red}✗ ${status}${reset} "

  PS1="$prod$who$dim@\h$reset $blue\w$reset$branch $failed$sign "
}

# First in PROMPT_COMMAND, so it still sees the exit code of your command.
case ";${PROMPT_COMMAND:-};" in
  *";__portfolio_prompt;"*) ;;
  *) PROMPT_COMMAND="__portfolio_prompt${PROMPT_COMMAND:+;$PROMPT_COMMAND}" ;;
esac
