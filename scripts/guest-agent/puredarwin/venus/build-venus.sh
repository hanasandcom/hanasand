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
cp "$here/metal-samplers.py" "$tmp/nix/pkgs/gpu/"
cd "$tmp"
sed -i '/^  postPatch =/i\  patches = lib.optional withWayland ./argon-wsi.patch;' nix/pkgs/mesa/mesa-venus.nix
sed -i '/mesa-venus-drm =/a\    venus-test = s.mesaVenusWaylandBuild;' nix/system/outputs.nix
sed -i '1s/^{ stdenv/{ pkgs, stdenv/' nix/pkgs/gpu/metal-objc-pd.nix
sed -i '/darling-metal-function-name.patch/a\    (cd $sourceRoot/darling-metal \&\& ${pkgs.python3}/bin/python3 ${./metal-samplers.py})' nix/pkgs/gpu/metal-objc-pd.nix
sed -i '/venus-test =/a\    metal-test = s.metalObjcPdNoxBuild.core; metal-llvm = pd.x86_64.llvmDrivers.out;' nix/system/outputs.nix
sed -i 's/s.packages) perSystem/s.packages \/\/ { venus-test = s.all.venus-test; metal-test = s.all.metal-test; metal-llvm = s.all.metal-llvm; }) perSystem/' flake.nix
extra=()
if [[ ${2:-} == --quartz-frame || ${2:-} == --quartz-tiles ]]; then
    patch -p1 < "$here/${2#--}.patch"
    sed -i '/metal-test = s.metalObjcPdNoxBuild.core/a\    ca-test = s.quartzcoreBuild;' nix/system/outputs.nix
    sed -i 's/metal-test = s.all.metal-test;/ca-test = s.all.ca-test; metal-test = s.all.metal-test;/' flake.nix
    extra=(.#ca-test)
fi
nix --extra-experimental-features 'nix-command flakes' build --no-link --print-out-paths --cores 4 -j 2 .#venus-test .#metal-test .#metal-llvm "${extra[@]}"
