#!/bin/sh
# Runs terminal-browser in this Herdr pane.
#
#   launch.sh <url>
#
# 1. Waits until Herdr's window shows this terminal. Kitty graphics are drawn
#    by the window's view, so a query or image sent before the view attaches
#    gets no answer and is dropped (tested on herdr-app 0.1.18, hc 0.1.22).
# 2. Removes terminal identity that herdr-core inherits from the program that
#    started it (cmux, Ghostty). terminal-browser picks a pane adapter from
#    those variables and would drive that other app (cmux CLI, Ghostty
#    AppleScript). With them removed it detects no adapter and uses this TTY.
# 3. Runs `terminal-browser open <url>` in this pane (no split).

url=${1-}

if [ -n "${TERMINAL_BROWSER_BIN-}" ]; then
  tb=$TERMINAL_BROWSER_BIN
elif command -v terminal-browser >/dev/null 2>&1; then
  tb=$(command -v terminal-browser)
elif [ -x "$HOME/.local/bin/terminal-browser" ]; then
  tb=$HOME/.local/bin/terminal-browser
else
  printf '\033[31mterminal-browser is not installed.\033[0m\n'
  printf 'Install it from https://terminal-browser.sh, then open the URL again.\n'
  printf 'Press Enter to close this pane.\n'
  read -r _ || true
  exit 127
fi

# Ask the terminal whether it draws Kitty graphics. Prints "ok", "no" or
# "none" (no answer). Reads with a short timeout until the DA1 reply (which
# always follows the graphics reply) arrives.
probe() {
  saved=$(stty -g 2>/dev/null) || { echo none; return; }
  stty -echo -icanon min 0 time 3 2>/dev/null
  printf '\033_Gi=31,a=q,t=d,f=24,s=1,v=1;AAAA\033\\\033[c' >/dev/tty
  reply=
  i=0
  while [ $i -lt 4 ]; do
    chunk=$(dd bs=512 count=1 2>/dev/null </dev/tty | od -An -c | tr -d ' \n')
    reply=$reply$chunk
    case $reply in *c) break ;; esac
    i=$((i + 1))
  done
  stty "$saved" 2>/dev/null
  case $reply in
    *Gi=31\;OK*) echo ok ;;
    *Gi=31*) echo no ;;
    *c) echo no ;;
    *) echo none ;;
  esac
}

waited=0
# Without a terminal there is no view to wait for; terminal-browser reports that itself.
[ -t 0 ] && [ -t 1 ] || waited=-1
while [ "$waited" -ge 0 ]; do
  state=$(probe)
  [ "$state" = ok ] && break
  if [ "$waited" -eq 0 ]; then
    printf 'Waiting for Herdr to show this pane before the browser starts...\n'
    printf 'Press Ctrl-C to cancel.\n'
  fi
  waited=$((waited + 1))
  # A shown pane answers within a second or two. After 20 tries the view is
  # attached but the terminal does not draw Kitty graphics: stop and explain.
  if [ "$state" = no ] && [ "$waited" -ge 20 ]; then
    printf '\033[31mThis terminal does not answer Kitty graphics queries.\033[0m\n'
    printf 'terminal-browser needs Kitty graphics to draw pages.\n'
    printf 'Press Enter to close this pane.\n'
    read -r _ || true
    exit 1
  fi
  sleep 0.5
done
[ "$waited" -gt 0 ] && printf '\033[H\033[2J'

# Foreign terminal identity inherited by herdr-core. Only names this script
# knows; herdr-core's own HC_* variables stay.
for name in $(env | sed -n 's/^\(CMUX_[A-Za-z0-9_]*\)=.*/\1/p'); do
  unset "$name"
done
unset GHOSTTY_SURFACE_ID GHOSTTY_BIN GHOSTTY_RESOURCES_DIR GHOSTTY_SHELL_FEATURES
unset TERM_PROGRAM TERM_PROGRAM_VERSION
# Never fold this pane into a browser in another pane.
TERMINAL_BROWSER_NO_MERGE=1
export TERMINAL_BROWSER_NO_MERGE

if [ -n "$url" ]; then
  "$tb" open "$url"
else
  "$tb" open
fi
code=$?
if [ "$code" -ne 0 ]; then
  printf '\n\033[31mterminal-browser exited with code %s.\033[0m\n' "$code"
  printf 'Press Enter to close this pane.\n'
  read -r _ || true
fi
exit "$code"
