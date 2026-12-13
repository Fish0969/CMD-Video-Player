#!/usr/bin/env bash
# Opens a window with the commands play, camera, test and setup. Works on every Linux that has bash.
#
#   bash open-linux.sh                    opens the window
#   bash open-linux.sh play video film    runs one command
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# A double click in a file manager may start this without a terminal, so find one.
if [ ! -t 0 ] && [ $# -eq 0 ] && [ -z "$PLAYER" ]; then
  export PLAYER="$root"
  for terminal in x-terminal-emulator qterminal konsole xfce4-terminal xterm; do
    command -v "$terminal" >/dev/null 2>&1 && exec "$terminal" -e bash "$root/scripts/open.sh"
  done
  command -v gnome-terminal >/dev/null 2>&1 && exec gnome-terminal -- bash "$root/scripts/open.sh"
fi
exec bash "$root/scripts/open.sh" "$@"
