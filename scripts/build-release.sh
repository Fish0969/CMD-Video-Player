#!/usr/bin/env bash
# Makes the files for a GitHub release in the "dist" folder, one for each system. Runs in Git Bash
# on Windows, and on Linux.
#
#   bash scripts/build-release.sh
set -e
cd "$(dirname "${BASH_SOURCE[0]}")/.."
name=cmd-video-player
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
rm -rf dist
mkdir -p dist "$work/common" "$work/windows" "$work/mac" "$work/linux"

cp -r src assets README.md package.json "$work/common/"
for system in windows mac linux; do
  mkdir "$work/$system/$name"
  cp -r "$work/common/." "$work/$system/$name/"
  mkdir "$work/$system/$name/scripts"
done
cp ./*.cmd "$work/windows/$name/"
cp scripts/setup.ps1 "$work/windows/$name/scripts/"
cp open-mac.command "$work/mac/$name/"
cp open-linux.sh "$work/linux/$name/"
for system in mac linux; do cp scripts/open.sh scripts/setup.sh scripts/shell.bash "$work/$system/$name/scripts/"; done

# The Linux file brings a short clip, so "play video motoros" works right away. Videos are not in
# the repository, so without one in the "videos" folder this part is skipped.
if [ -f videos/motoros.mp4 ]; then
  mkdir "$work/linux/$name/videos"
  cp videos/motoros.mp4 "$work/linux/$name/videos/"
  cat > "$work/linux/$name/videos/CREDITS.txt" <<'TEXT'
motoros.mp4: scenes from "Morevna Episode 3" by Morevna Project (https://morevnaproject.org/)
Source: https://commons.wikimedia.org/wiki/File:Morevna_Episode_3.0.2_(English).webm
License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
Changes: cut to 8 seconds, made smaller, sound removed.
TEXT
else
  echo 'Note: videos/motoros.mp4 is missing, so the Linux file has no test video.'
fi

# pack <system> <file>: everything readable, and only the scripts that are opened can be started.
pack() {
  (
    cd "$work/$1"
    tar --owner=0 --group=0 --mode=u=rwX,go=rX --exclude='open-*' -cf "$work/$1.tar" "$name"
    tar --owner=0 --group=0 --mode=755 -rf "$work/$1.tar" "$name"/open-*
  )
  gzip -9 -c "$work/$1.tar" > "$2"
}

pack mac "dist/$name-macos.tar.gz"

# Linux gets one single file: a small script with the packed program behind it.
pack linux "$work/linux.tar.gz"
version="$(sha256sum "$work/linux.tar.gz" | cut -c 1-16)"
sed "s/@VERSION@/$version/" scripts/linux-header.sh > "dist/$name-linux.run"
cat "$work/linux.tar.gz" >> "dist/$name-linux.run"
chmod +x "dist/$name-linux.run"

if command -v zip >/dev/null 2>&1; then (cd "$work/windows" && zip -qr "$work/windows.zip" "$name")
else (cd "$work/windows" && /c/Windows/System32/tar.exe -a -cf ../windows.zip "$name")
fi
cp "$work/windows.zip" "dist/$name-windows.zip"
ls -l dist
