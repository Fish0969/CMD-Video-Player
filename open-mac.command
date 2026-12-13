#!/usr/bin/env bash
# Double click this file to open a window with the commands play, camera, test and setup.
exec bash "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/scripts/open.sh" "$@"
