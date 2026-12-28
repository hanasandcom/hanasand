FROM ubuntu:26.04
# QEMU advertises Venus without the server, but the first blob fails with EINVAL.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    qemu-system-x86 qemu-system-gui ovmf vulkan-tools libegl1 libgl1 libgbm1
RUN apt-get install -y --no-install-recommends virgl-server \
    && test -x /usr/libexec/virgl_render_server \
    && qemu-system-x86_64 -device virtio-gpu-gl-pci,help | grep -q 'venus=' \
    && rm -rf /var/lib/apt/lists/*
