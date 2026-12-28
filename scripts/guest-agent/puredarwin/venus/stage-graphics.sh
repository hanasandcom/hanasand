#!/bin/bash
set -euo pipefail
raw=$(realpath "${1:?qualified disk}")
dir=/usr/local/lib/hanasand/venus
install -d -m 0700 "$dir"
cd "$dir"
dev=$(losetup -rf --show -o 68157440 "$raw")
trap 'losetup -d "$dev"' EXIT
dd if="$raw" of=esp bs=1M skip=1 count=64 status=none
for f in /usr/lib/libLLVMDrivers.dylib /usr/lib/libvulkan_virtio.dylib /System/Library/Frameworks/Metal.framework/Versions/A/Metal /System/Library/Frameworks/QuartzCore.framework/Versions/A/QuartzCore /System/Library/Frameworks/CoreVideo.framework/Versions/A/CoreVideo /usr/lib/libWindowServer.dylib /bin/neuswc /usr/share/vulkan/icd.d/virtio_icd.x86_64.json; do
    mkdir -p "files$(dirname "$f")"
    debugfs -R "cat $f" "$dev" >"files$f"
    test -s "files$f"
done
sha256sum esp $(find files -type f | sort) > SHA256SUMS
cat SHA256SUMS
