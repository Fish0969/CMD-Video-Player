# The commands of the window that open-linux.sh and open-mac.command open.

player() { node "$PLAYER/src/cli.js" "$@"; }
play() { player play "$@"; }
camera() { player play camera choose; }
setup() { bash "$PLAYER/scripts/setup.sh" "$@"; hash -r; }

# The shell has its own "test" command, which still gets everything that is not an animation.
test() {
  case "$#:$1" in
    0:* | 1:[a-z]*) player test "$@" ;;
    *) builtin test "$@" ;;
  esac
}

PS1='\[\033[38;5;211m\]video player\[\033[0m\] \w > '
