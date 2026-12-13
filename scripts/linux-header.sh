#!/usr/bin/env bash
# CMD Video Player for Linux, in one file. Start it with: bash cmd-video-player-linux.run
# It puts the program into your own folder and opens it. To remove everything again, delete
# ~/.local/share/cmd-video-player
target="${XDG_DATA_HOME:-$HOME/.local/share}/cmd-video-player"
if [ "$(cat "$target/.version" 2>/dev/null)" != '@VERSION@' ]; then
  mkdir -p "$target" || exit 1
  # The "tools" folder with the downloaded programs stays when a newer version comes.
  rm -rf "$target/src" "$target/scripts" "$target/assets"
  if ! tail -n +19 "${BASH_SOURCE[0]}" | tar -xz -C "$target" --strip-components 1; then
    echo 'This file is damaged. Please download it again.'
    exit 1
  fi
  echo '@VERSION@' > "$target/.version"
fi
exec bash "$target/open-linux.sh" "$@"
exit 1
# Everything after this line is the packed program.
