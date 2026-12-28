#!/usr/bin/env bash
# Build the experimental display link in an independent copy of the prepared Venus tree.
set -euo pipefail
src=$(realpath "${1:?prepared PureDarwin Venus source tree required}")
here=$(cd "$(dirname "$0")" && pwd)
test -f "$src/src/Frameworks/CoreVideo/CVDisplayLink.m"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tar -C "$src" --exclude=.git -cf - . | tar -xf - -C "$tmp"
cd "$tmp"
patch -s --fuzz=0 -p1 < "$here/corevideo-clock.patch"
nix --extra-experimental-features 'nix-command flakes' build --no-link --print-out-paths \
    --cores 3 -j2 path:.#legacyPackages.x86_64-linux.pd.x86_64.corevideo
