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

if ! command -v node >/dev/null 2>&1; then
  # Keep the window open when a double click opened it.
  read -r -p 'Press Enter to close. '
  exit 1
fi
exec node "$PLAYER/src/cli.js" "$@"
