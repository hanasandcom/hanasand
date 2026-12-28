#!/bin/bash
# Install the tested userspace in its own LXD data directory. No global loader changes.
set -euo pipefail
image=${1:?supply the verified local image ID}
[[ $image =~ ^sha256:[0-9a-f]{64}$ ]]
[[ $EUID == 0 && -d /var/snap/lxd/common ]]
base=/var/snap/lxd/common/hanasand-venus
install -d -m 0755 "$base"
dest="$base/${image#sha256:}"
test ! -e "$dest"
tmp=$(mktemp -d "$base/.candidate-XXXXXXXX")
container=$(docker create --network none "$image" /usr/bin/true)
trap 'docker rm "$container" >/dev/null' EXIT
mkdir -p "$tmp"/{bin,lib,share}
for file in /usr/bin/qemu-system-x86_64 /usr/libexec/virgl_render_server; do
    docker cp "$container:$file" "$tmp/bin/"
done
docker cp "$container:/usr/lib/x86_64-linux-gnu/." "$tmp/lib/"
docker cp "$container:/usr/local/lib/venus/libvirglrenderer.so.1" "$tmp/lib/"
docker cp "$container:/usr/share/qemu" "$tmp/share/"
docker cp "$container:/usr/share/glvnd" "$tmp/share/"
install -m 0755 "$(dirname "$0")/venus-qemu" "$tmp/bin/venus-qemu"
sed 's/libGLX_nvidia.so.0/libEGL_nvidia.so.0/g' /usr/share/vulkan/icd.d/nvidia_icd.json > "$tmp/share/nvidia-egl.json"
grep -qF libEGL_nvidia.so.0 "$tmp/share/nvidia-egl.json"
"$tmp/bin/venus-qemu" -device virtio-gpu-gl-pci,help | grep 'venus=' >/dev/null
"$tmp/bin/venus-qemu" -display help | grep egl-headless >/dev/null
find "$tmp" -type f -exec chmod u-s,g-s,go-w {} +
chmod 0755 "$tmp"
mv -T "$tmp" "$dest"
printf '%s\n' "$dest"
