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
# Optional private SPICE socket and probe. Never bind a public display.
runtime=pd-venus:local
threads=1
if [[ ${5:-} == --push-display ]]; then
    [[ ${3:-} == --spice ]] || { echo "Push display needs --spice" >&2; exit 1; }
    threads=4
    runtime=pd-venus:damage-10.2.1
fi
display=()
if [[ ${6:-} == --lxd-layout ]]; then
    [[ ${5:-} == --push-display && ${4:-} == --gpu-local ]] || exit 2
    display+=(-e PD_LXD_LAYOUT=1)
fi
if [[ ${3:-} == --spice ]]; then
    display+=(-e PD_SPICE=1)
fi
cpu=(--cpus=3 -e PD_VCPUS=4)
if [[ ${4:-} == --gpu-local ]]; then
    numa=$(cat "/sys/class/drm/${node##*/}/device/numa_node")
    [[ $numa =~ ^[0-9]+$ ]] || { echo "GPU has no NUMA node" >&2; exit 1; }
    # Pick one thread per physical core without reserving cores from other workloads.
    cores=$(lscpu -p=CPU,CORE,NODE | awk -F, -v n="$numa" '
        !/^#/ && $3 == n && !seen[$2]++ {printf "%s%s", sep, $1; sep=","; count++}
        END {if (count < 6) exit 1}') || { echo "Need six local cores" >&2; exit 1; }
    cpu=(--cpuset-cpus="$cores" --cpuset-mems="$numa" --cpu-period=5000 --cpu-quota=30000 -e PD_VCPUS=6)
fi
exec docker run "${display[@]}" "${cpu[@]}" --rm --network none --memory=5g --pids-limit=192 \
    --gpus "device=$gpu" --device /dev/kvm --device /dev/udmabuf --device "$node" \
    -e LP_NUM_THREADS="$threads" -e __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
    -e NVIDIA_DRIVER_CAPABILITIES=graphics,compute,utility -e VK_DRIVER_FILES=/tmp/venus-nvidia.json \
    -v "$icd:$icd:ro" -v "$disk:/argon.raw:ro" "$runtime" sh -ec '
        test -x /usr/libexec/virgl_render_server
        # Use NVIDIA Vulkan directly without forcing the display onto NVIDIA EGL.
        sed "s/libGLX_nvidia.so.0/libEGL_nvidia.so.0/g" /usr/share/vulkan/icd.d/nvidia_icd.json > "$VK_DRIVER_FILES"
        cp /usr/share/OVMF/OVMF_VARS_4M.fd /tmp/vars
        if [ "${PD_SPICE:-}" = 1 ]; then
            set -- "$1" -device virtio-tablet-pci -device virtio-keyboard-pci \
                -spice unix=on,addr=/tmp/pd.spice,disable-ticketing=on,image-compression=off,streaming-video=off
            (sleep 25; python3 -u /usr/local/lib/venus/spice-scroll.py /tmp/pd.spice) &
            probe=$!
        fi
        rendernode=$1
        shift
        if [ "${PD_LXD_LAYOUT:-}" = 1 ]; then
            set -- -machine q35,accel=kvm,graphics=off,usb=off -m 4096 \
                -object memory-backend-memfd,id=mem0,size=4096M,share=on \
                -numa node,nodeid=0,memdev=mem0 -smp 6,sockets=1,cores=6,threads=1 \
                -device pcie-root-port,id=qemu_pcie3,chassis=3 \
                -device virtio-gpu-gl-pci,id=qemu_gpu,bus=qemu_pcie3,addr=00.0,venus=on,blob=on,hostmem=1G "$@"
        else
            set -- -object memory-backend-memfd,id=mem,size=4096M,share=on \
                -machine q35,accel=kvm,memory-backend=mem -m 4096 -smp "$PD_VCPUS" \
                -device virtio-gpu-gl-pci,venus=on,blob=on,hostmem=1G "$@"
        fi
        timeout -k 5 155 qemu-system-x86_64 -cpu host \
            -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd \
            -drive if=pflash,format=raw,file=/tmp/vars -vga none \
            -display "egl-headless,rendernode=$rendernode" "$@" \
            -drive file=/argon.raw,if=virtio,format=raw,snapshot=on -nic none -serial stdio || code=$?
        if [ -n "${probe:-}" ]; then
            [ "${code:-0}" = 124 ] || exit 1
            wait "$probe"
        else
            exit "${code:-0}"
        fi
    ' sh "$node"
