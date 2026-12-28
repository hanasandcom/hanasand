#!/usr/bin/env bash
# Use the newer cross toolchain with the desktop's actual AppKit and launch API.
set -euo pipefail
src=$(realpath "${1:?PureDarwin checkout containing v2026.12.1 and the Venus revision}")
services=$(realpath "${2:?CoreServices Mach-O from the disposable desktop image}")
test -s "$services"
here=$(cd "$(dirname "$0")" && pwd)
rev=88ed6a6069b28f8f06aabf3e61f2d757389d65d1
desktop=111aea1a549e8a7df05f2bad6e38790393281016
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$src" archive "$rev" -- . ':(exclude)src/Frameworks/AppKit' | tar -x -C "$tmp"
crypto=$(git -C "$src" rev-parse "$rev:external/corecrypto")
git -C "$src/external/corecrypto" archive "$crypto" | tar -x -C "$tmp/external/corecrypto"
git -C "$src" archive "$desktop" src/Frameworks/AppKit | tar -x -C "$tmp"
mkdir "$tmp/clock-include"
git -C "$src" archive "$desktop:src/Libraries/CoreServices/include" | tar -x -C "$tmp/clock-include"
cp "$services" "$tmp/CoreServices"
cd "$tmp"
patch --fuzz=0 -p1 < "$here/appkit-event-clock.patch"
sed -i 's|if $cc $cflags $opt -c|if $cc $cflags -O2 -c|;s|${coreservices}/usr/include|${../../../clock-include}|;s|-framework CoreServices |${../../../CoreServices} |' nix/pkgs/apple/appkit.nix
sed -i '/mesa-venus-drm =/a\    appkit-test = s.appkitBuild;' nix/system/outputs.nix
sed -i 's/s.packages) perSystem/s.packages \/\/ { appkit-test = s.all.appkit-test; }) perSystem/' flake.nix
nix --extra-experimental-features 'nix-command flakes' build --no-link --print-out-paths --cores 3 -j2 path:.#appkit-test
