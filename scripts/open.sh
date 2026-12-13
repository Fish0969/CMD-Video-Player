#!/usr/bin/env bash
# Used by open-linux.sh and open-mac.command.
PLAYER="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PLAYER
# Programs downloaded by setup come first.
export PATH="$PLAYER/tools/node:$PLAYER/tools/ffmpeg:$PATH"

if [ "$1" = setup ]; then
  shift
  exec bash "$PLAYER/scripts/setup.sh" "$@"
fi
if ! bash "$PLAYER/scripts/setup.sh" --check; then
  bash "$PLAYER/scripts/setup.sh"
  echo
fi

if [ $# -gt 0 ]; then
  command -v node >/dev/null 2>&1 || exit 1
  [ "$1" = camera ] && set -- play camera choose
  exec node "$PLAYER/src/cli.js" "$@"
fi

if command -v node >/dev/null 2>&1; then node "$PLAYER/src/cli.js" help; else echo 'Node.js is missing. Type: setup'; fi
echo
export BASH_SILENCE_DEPRECATION_WARNING=1
exec bash --noprofile --rcfile "$PLAYER/scripts/shell.bash" -i
