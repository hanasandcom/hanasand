FROM ubuntu:26.04 AS renderer
RUN sed -i 's/^Types: deb$/Types: deb deb-src/' /etc/apt/sources.list.d/ubuntu.sources \
    && apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    gcc libc6-dev meson ninja-build pkg-config libdrm-dev libegl-dev libepoxy-dev libvulkan-dev \
    libgbm-dev libx11-dev libgl-dev patch python3-yaml xz-utils bzip2
WORKDIR /build
COPY virgl-idle.patch .
RUN apt-get source --download-only virglrenderer \
    && tar xf virglrenderer*.orig.tar.* \
    && cd virglrenderer-1.2.0 \
    && tar xOf ../*debian.tar.xz debian/patches/fix-c23.patch | patch -p1 \
    && patch -p1 < ../virgl-idle.patch \
    && meson setup build --prefix=/usr -Dvenus=true -Drender-server-worker=process -Dbuildtype=release -Dtests=false -Dvideo=false \
    && ninja -C build -j3 \
    && cp -L build/src/libvirglrenderer.so /build/libvirglrenderer.so.1

FROM ubuntu:26.04
# QEMU advertises Venus without the server, but the first blob fails with EINVAL.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    qemu-system-x86 qemu-system-gui ovmf vulkan-tools libegl1 libgl1 libgbm1
RUN apt-get install -y --no-install-recommends virgl-server \
    && test -x /usr/libexec/virgl_render_server \
    && qemu-system-x86_64 -device virtio-gpu-gl-pci,help | grep -q 'venus=' \
    && rm -rf /var/lib/apt/lists/*
COPY --from=renderer /build/libvirglrenderer.so.1 /usr/local/lib/venus/libvirglrenderer.so.1
ENV LD_LIBRARY_PATH=/usr/local/lib/venus

RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    qemu-system-modules-spice python3-gi gir1.2-spiceclientglib-2.0 \
    && rm -rf /var/lib/apt/lists/*
COPY spice-scroll.py /usr/local/lib/venus/spice-scroll.py
