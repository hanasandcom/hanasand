#!/usr/bin/env bash
# Use a temporary source tree to leave the operator's checkout untouched.
set -euo pipefail
src=$(realpath "${1:?PureDarwin checkout}")
here=$(cd "$(dirname "$0")" && pwd)
rev=88ed6a6069b28f8f06aabf3e61f2d757389d65d1
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$src" archive "$rev" | tar -x -C "$tmp"
crypto=$(git -C "$src" rev-parse "$rev:external/corecrypto")
git -C "$src/external/corecrypto" archive "$crypto" | tar -x -C "$tmp/external/corecrypto"
cp "$here/argon-wsi.patch" "$tmp/nix/pkgs/mesa/"
cd "$tmp"
sed -i '/^  postPatch =/i\  patches = lib.optional withWayland ./argon-wsi.patch;' nix/pkgs/mesa/mesa-venus.nix
sed -i '/mesa-venus-drm =/a\    venus-test = s.mesaVenusWaylandBuild;' nix/system/outputs.nix
sed -i 's/s.packages) perSystem/s.packages \/\/ { venus-test = s.all.venus-test; }) perSystem/' flake.nix
nix --extra-experimental-features 'nix-command flakes' build --no-link --print-out-paths --cores 4 -j 2 .#venus-test
