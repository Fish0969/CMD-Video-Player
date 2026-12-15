#!/usr/bin/env bash
# The Linux and macOS version of setup.ps1: checks for Node.js and FFmpeg, and offers to download
# what is missing. Everything goes into the "tools" folder of this project. Nothing is installed
# system-wide, so deleting "tools" removes it all again.
#
#   setup.sh           asks before downloading
#   setup.sh --yes     downloads everything that is missing
#   setup.sh --check   only answers with its exit code whether something is missing

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tools="$root/tools"
work="$tools/download"
node_base='https://nodejs.org/dist/latest-v24.x'
# On Linux, ffplay has to know PulseAudio. These builds do, many others are silent.
linux_ffmpeg='https://github.com/BtbN/FFmpeg-Builds/releases/download/latest'
mac_ffmpeg='https://ffmpeg.martin-riedl.de'
oldest_node=18
export PATH="$tools/node:$tools/ffmpeg:$PATH"

green() { printf '\033[32m%s\033[0m\n' "$1"; }
yellow() { printf '\033[33m%s\033[0m\n' "$1"; }
has() { command -v "$1" >/dev/null 2>&1; }

stop() {
  printf '\n\033[31mSetup stopped: %s\033[0m\n' "$1"
  rm -rf "$work"
  exit 1
}

node_version() {
  local version
  version="$(node --version 2>/dev/null)" || version=v0
  version="${version#v}"
  echo "${version%%.*}"
}

# Versions before 5.1 do not understand the sound settings this program uses.
ffmpeg_is_new() { ffmpeg -hide_banner -h demuxer=s16le 2>/dev/null | grep -q ch_layout; }
node_is_fine() { has node && [ "$(node_version)" -ge "$oldest_node" ] 2>/dev/null; }
ffmpeg_is_fine() { has ffmpeg && has ffplay && ffmpeg_is_new; }

# fetch <address> <file>. The download servers sometimes fail for a moment, so it tries again.
fetch() {
  local try
  for try in 1 2 3 4 5; do
    if has curl; then
      # Small files need no progress bar.
      case "$2" in
        *.txt) curl --fail --location --silent --output "$2" "$1" && return 0 ;;
        *) curl --fail --location --progress-bar --output "$2" "$1" && return 0 ;;
      esac
    elif has wget; then
      wget -q -O "$2" "$1" && return 0
    else
      stop 'curl or wget is needed for downloading.'
    fi
    sleep 1
  done
  return 1
}

sha256() {
  if has sha256sum; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d ' ' -f 1
}

# download <address> <file> <checksum>
download() {
  fetch "$1" "$2" || stop 'The download failed. Check your internet connection and try again.'
  [ "$(sha256 "$2")" = "$3" ] || stop 'The downloaded file is damaged or not the original one, so it was deleted.'
}

install_node() {
  local list="$work/node.txt" line checksum file
  echo 'Downloading Node.js ...'
  fetch "$node_base/SHASUMS256.txt" "$list" || stop 'Could not find the Node.js download.'
  # The official list has one line per file: checksum, two spaces, file name.
  line="$(grep -E "node-v[0-9.]+-$node_system-$node_cpu\.tar\.gz$" "$list" | head -n 1)"
  [ -n "$line" ] || stop 'Could not find the Node.js download.'
  checksum="${line%% *}"
  file="${line##* }"
  download "$node_base/$file" "$work/node.tar.gz" "$checksum"
  mkdir -p "$work/node"
  tar -xzf "$work/node.tar.gz" -C "$work/node" --strip-components 1 || stop 'The Node.js download could not be opened.'
  rm -rf "$tools/node"
  mkdir -p "$tools/node"
  mv "$work/node/bin/node" "$work/node/LICENSE" "$tools/node/"
  "$tools/node/node" --version >/dev/null 2>&1 || stop 'This Node.js does not run on your system. Install Node.js with your package manager instead.'
  green '  Done: tools/node'
}

install_linux_ffmpeg() {
  local list="$work/ffmpeg.txt" line checksum file
  fetch "$linux_ffmpeg/checksums.sha256" "$list" || stop 'Could not find the FFmpeg download.'
  # One line per file: checksum, two spaces, file name. The last one is the newest version.
  line="$(grep -E "ffmpeg-n[0-9.]+-latest-$ffmpeg_cpu-gpl-[0-9.]+\.tar\.xz$" "$list" | sort -k 2 -V | tail -n 1)"
  [ -n "$line" ] || stop 'Could not find the FFmpeg download.'
  checksum="${line%% *}"
  file="${line##* }"
  download "$linux_ffmpeg/$file" "$work/ffmpeg.tar.xz" "$checksum"
  mkdir -p "$work/unpacked"
  tar -xJf "$work/ffmpeg.tar.xz" -C "$work/unpacked" --strip-components 1 2>/dev/null ||
    stop 'The FFmpeg download could not be opened. Install "xz" (on Debian and Ubuntu: xz-utils) and try again.'
  mv "$work/unpacked/bin/ffmpeg" "$work/unpacked/bin/ffplay" "$work/unpacked/LICENSE.txt" "$work/ffmpeg/"
}

install_mac_ffmpeg() {
  local page="$work/page.txt" program address checksum
  # The "latest" links of this site fail half of the time, but its front page always has the real
  # addresses. Releases have a plain number like 9.1 there, and test versions do not.
  fetch "$mac_ffmpeg/" "$page" || stop 'Could not find the FFmpeg download.'
  for program in ffmpeg ffplay; do
    address="$(grep -oE "/download/macos/$ffmpeg_cpu/[0-9]+_[0-9.]+/$program\.zip" "$page" | head -n 1)"
    [ -n "$address" ] || stop 'Could not find the FFmpeg download.'
    address="$mac_ffmpeg$address"
    fetch "$address.sha256" "$work/$program.txt" || stop 'Could not find the FFmpeg download.'
    checksum="$(cut -c 1-64 "$work/$program.txt" | head -n 1)"
    download "$address" "$work/$program.zip" "$checksum"
    unzip -q -o "$work/$program.zip" -d "$work/ffmpeg" || stop 'The FFmpeg download could not be opened.'
  done
}

install_ffmpeg() {
  echo 'Downloading FFmpeg ...'
  mkdir -p "$work/ffmpeg"
  if [ "$node_system" = linux ]; then install_linux_ffmpeg; else install_mac_ffmpeg; fi
  chmod +x "$work/ffmpeg/ffmpeg" "$work/ffmpeg/ffplay" || stop 'The FFmpeg download is not complete.'
  rm -rf "$tools/ffmpeg"
  mv "$work/ffmpeg" "$tools/ffmpeg"
  "$tools/ffmpeg/ffmpeg" -version >/dev/null 2>&1 || stop 'This FFmpeg does not run on your system. Install FFmpeg with your package manager instead.'
  green '  Done: tools/ffmpeg'
}

confirm() {
  local answer
  [ "$yes" ] && return 0
  read -r -p "Download $1 into this project's tools folder? [Y/N] " answer
  case "$answer" in [Yy]*) return 0 ;; *) return 1 ;; esac
}

if [ "$1" = '--check' ]; then
  node_is_fine && ffmpeg_is_fine
  exit
fi
yes=''
[ "$1" = '--yes' ] && yes=1

node_system=''
node_cpu=''
case "$(uname -s)" in
  Linux) node_system=linux ;;
  Darwin) node_system=darwin ;;
  *) stop 'This setup is for Linux and macOS. On Windows open player.cmd.' ;;
esac
case "$node_system $(uname -m)" in
  'linux x86_64') node_cpu=x64 ffmpeg_cpu=linux64 ;;
  'linux aarch64' | 'linux arm64') node_cpu=arm64 ffmpeg_cpu=linuxarm64 ;;
  'darwin x86_64') node_cpu=x64 ffmpeg_cpu=amd64 ;;
  'darwin arm64') node_cpu=arm64 ffmpeg_cpu=arm64 ;;
esac

echo 'Checking what CMD Video Player needs...'
echo
needs_node=1
needs_ffmpeg=1
if node_is_fine; then needs_node=''; green "Node.js: OK (version $(node_version))"
elif has node; then yellow "Node.js: too old (version $(node_version), needs $oldest_node or newer)"
else yellow 'Node.js: missing (needed for everything)'
fi
if ffmpeg_is_fine; then needs_ffmpeg=''; green 'FFmpeg: OK'
elif ! has ffmpeg; then yellow 'FFmpeg: missing (needed for playing videos, not for the tests)'
elif ! has ffplay; then yellow 'FFmpeg: ffplay is missing, so videos have no sound'
else yellow 'FFmpeg: too old (needs 5.1 or newer)'
fi
echo

if [ "$needs_node$needs_ffmpeg" ] && [ -z "$node_cpu" ]; then
  stop "There is no download for this processor ($(uname -m)). Install Node.js and FFmpeg with your package manager."
fi

get_node=''
get_ffmpeg=''
if [ "$needs_node" ] && [ "$needs_ffmpeg" ]; then
  choice=1
  if [ -z "$yes" ]; then
    echo "What should be downloaded into this project's tools folder?"
    echo '  1 = both (about 120 MB)'
    echo '  2 = only Node.js (about 55 MB), enough for the tests'
    echo '  3 = only FFmpeg (about 65 MB)'
    echo '  0 = nothing'
    read -r -p 'Type 1, 2, 3 or 0 and press Enter: ' choice
  fi
  case "$choice" in 1 | 2) get_node=1 ;; esac
  case "$choice" in 1 | 3) get_ffmpeg=1 ;; esac
elif [ "$needs_node" ]; then
  confirm 'Node.js (about 55 MB)' && get_node=1
elif [ "$needs_ffmpeg" ]; then
  confirm 'FFmpeg (about 65 MB)' && get_ffmpeg=1
fi

if [ "$get_node$get_ffmpeg" ]; then
  rm -rf "$work"
  mkdir -p "$work" || stop 'The tools folder could not be created.'
  trap 'rm -rf "$work"' EXIT
  if [ "$get_node" ]; then install_node; needs_node=''; fi
  if [ "$get_ffmpeg" ]; then install_ffmpeg; needs_ffmpeg=''; fi
  echo
fi

if [ "$needs_node" ]; then
  yellow 'Nothing can run without Node.js. Start setup again when you want to get it.'
  exit 1
fi
if [ "$needs_ffmpeg" ]; then yellow 'Ready for the tests! Try this: test eye'
else green 'Ready! Type play and drop a video into the window.'
fi
