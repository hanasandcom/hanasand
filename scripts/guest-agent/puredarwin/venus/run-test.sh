#!/bin/bash
# Start an isolated copy. Never boot a live LXD disk or expose its guest agent.
set -euo pipefail
disk=$(realpath -e "${1:?specify a disposable raw Argon image}")
[[ -f $disk && $disk != /data/lxd/* && $disk != *:* ]]
gpu=${2:-7}
[[ $gpu =~ ^[0-9]+$ ]]
pci=$(nvidia-smi -i "$gpu" --query-gpu=pci.bus_id --format=csv,noheader)
node=$(realpath -e "/dev/dri/by-path/pci-${pci:4}-render" 2>/dev/null || realpath -e "/dev/dri/by-path/pci-$(echo "${pci:4}" | tr A-F a-f)-render")
[[ $node == /dev/dri/renderD* ]]
icd=/usr/share/vulkan/icd.d/nvidia_icd.json
test -s "$icd"
exec docker run --rm --network none --cpus=3 --memory=5g --pids-limit=192 \
    --gpus "device=$gpu" --device /dev/kvm --device /dev/udmabuf --device "$node" \
    -e LP_NUM_THREADS=1 -e __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
    -e NVIDIA_DRIVER_CAPABILITIES=graphics,compute,utility -e VK_DRIVER_FILES=/tmp/venus-nvidia.json \
    -v "$icd:$icd:ro" -v "$disk:/argon.raw:ro" pd-venus:local sh -ec '
        test -x /usr/libexec/virgl_render_server
        # Use NVIDIA Vulkan directly without forcing the display onto NVIDIA EGL.
        sed "s/libGLX_nvidia.so.0/libEGL_nvidia.so.0/g" /usr/share/vulkan/icd.d/nvidia_icd.json > "$VK_DRIVER_FILES"
        cp /usr/share/OVMF/OVMF_VARS_4M.fd /tmp/vars
        exec timeout -k 5 120 qemu-system-x86_64 \
            -object memory-backend-memfd,id=mem,size=4096M,share=on \
            -machine q35,accel=kvm,memory-backend=mem -m 4096 -cpu host -smp 4 \
            -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd \
            -drive if=pflash,format=raw,file=/tmp/vars -vga none \
            -display "egl-headless,rendernode=$1" \
            -device virtio-gpu-gl-pci,venus=on,blob=on,hostmem=1G \
            -drive file=/argon.raw,if=virtio,format=raw,snapshot=on -nic none -serial stdio
    ' sh "$node"
