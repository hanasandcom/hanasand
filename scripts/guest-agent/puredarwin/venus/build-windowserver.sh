#!/usr/bin/env bash
set -euo pipefail
src=$(realpath "${1:?PureDarwin checkout with v2026.12.1 and corecrypto}")
here=$(cd "$(dirname "$0")" && pwd)
desktop=111aea1a549e8a7df05f2bad6e38790393281016
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$src" archive "$desktop" | tar -x -C "$tmp"
crypto=$(git -C "$src" rev-parse "$desktop:external/corecrypto")
git -C "$src/external/corecrypto" archive "$crypto" | tar -x -C "$tmp/external/corecrypto"
cd "$tmp"
patch --fuzz=0 -p1 < "$here/windowserver-damage.patch"
patch --fuzz=0 -p1 < "$here/virtio-display-damage.patch"
patch --fuzz=0 -p1 < "$here/swc-copy.patch"
sed -i 's/inherit (outputs) packages legacyPackages;/packages = outputs.packages \/\/ { swc-test = neuswcBuild; ws-test = windowserverBuild; gpu-test = kextBuilds.IOVirtIOGPU; }; inherit (outputs) legacyPackages;/' flake.nix
nix --extra-experimental-features 'nix-command flakes' build --no-link --print-out-paths --cores 3 -j2 path:.#ws-test path:.#gpu-test path:.#swc-test
