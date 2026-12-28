# Argon Venus validation on Inspur

This is the standalone renderer test. It does not replace LXD, serve a public console or attach to a running disk.

Build with `docker build -t pd-venus:local .` here. The NVIDIA container runtime must supply graphics libraries for the chosen device. The host needs KVM, udmabuf, the NVIDIA ICD manifest and the corresponding DRM render node. Use a disposable raw disk exported from the approved Argon image. Run `./run-test.sh /absolute/path/to/test.raw 7` for GPU 7. The test boots without networking and discards disk writes. Exit 124 indicates the two-minute timeout, not a successful render.

Build pdvktri from the PureDarwin revision in the parent README. Generate the headers from src/Tools/pdvktri with `glslangValidator -V --vn tri_vert -o tri_vert.h tri.vert` and the corresponding frag command. Compile in an Argon SDK guest with Vulkan headers and `clang -I. pdvktri.c -lvulkan -o pdvktri`. Include that binary and test-render.sh in the disposable image and run `bash test-render.sh /pdvktri` from the serial console using bash. Verify the device, fence, pixel samples and coverage in the log. The driver may interpolate slightly differently, so inspect any checksum difference.

The first host blob (135168 bytes) returns EINVAL with a broken pipe when the renderer server is missing. The QEMU device and kernel can still advertise Venus. Installing virgl-server alongside the matching libvirglrenderer resolves the failure. Verify the guest render even when vulkaninfo lists the GPU.

A successful offscreen triangle does not demonstrate hardware compositing in Chrome, SPICE display support, LXD guest management or GPU release on console disconnect. Do not replace the production VM with this test launcher.

## Metal executor test

Apply `metal-offscreen.patch` with `git apply` at the root of PureDarwin revision
`88ed6a6069b28f8f06aabf3e61f2d757389d65d1`. This patch is for test builds.
The Metal executor requests a swapchain even when initializing for offscreen work.
If Vulkan rejects the extension list, the patch retries once without the swapchain
and keeps presentation handles unavailable on that path.

Build the test on Argon with the tree's Vulkan headers and Darwin SDK. From the
PureDarwin checkout, set TEST to the absolute path of test-metal-device.c and run

```sh
clang -O1 -Wl,-dead_strip -Isrc/Tools "$TEST" src/Tools/airjitd/vulkan/vk.c -o test-metal-device
VK_DRIVER_FILES=/usr/share/vulkan/icd.d/virtio_icd.x86_64.json ./test-metal-device
```

Exit 1 indicates failure. Exit 2 means only the offscreen executor initialized.
Exit 0 means a V100 device was created with the swapchain extension enabled.
Even exit 0 requires a separate window presentation test and a Chrome test.

## Experimental Venus Wayland build

Run `./build-venus.sh /path/to/PureDarwin` on Linux with Nix, GNU sed and
the initialized corecrypto submodule. The command prints the Nix output.
Use its `usr/lib/libvulkan_virtio.dylib` in a disposable, offline Argon guest.
Keep the original library for rollback. The build uses the Wayland variant
with libdrm-virtgpu, matching the Argon desktop image.

Mesa 26.0.3 disables the swapchain extension when the host cannot import
SYNC_FD semaphores. For NVIDIA drivers before 590.48.1, Venus already
uses shared-memory staging for Wayland. In that configuration the patch
waits for the temporary acquire payload on the guest and submits a signal
of the restored binary semaphore on the same queue before its wait.
It leaves external semaphore import capabilities unchanged.
This is an experimental compatibility path. It does not implement arbitrary
external semaphore interoperability or establish Vulkan conformance.

Check test-metal-device first. Then verify visible Chrome output, GPU process
stability, scroll events and memory release after the last viewer disconnects.
A successful device test alone is insufficient for rolling out the guest image.

## Chrome sampler compatibility

The build also outputs Metal.framework and libLLVMDrivers.dylib. The Argon
test image has libLLVM.dylib but lacks the separate driver library. Install
the latter at /usr/lib/libLLVMDrivers.dylib in the disposable image before
replacing /System/Library/Frameworks/Metal.framework/Versions/A/Metal.
Retain the image's GLFW dependency at /usr/local/lib/libglfw.3.dylib.

Chrome uses Metal's sampler selectors with explicit LOD clamps. The build
adds the vertex, fragment and compute selectors to Darling Metal and forwards
their arguments to the corresponding Indium overloads. This prevents the
unrecognized-selector crash. Indium currently binds the sampler without
applying per-binding LOD overrides. A crash-free device probe does not
verify WebGL pixel correctness.

For validation, run Chrome with ANGLE Metal, watch for GPU process exits,
context loss and unrecognized selectors, then check the visible canvas
against known pixels. Use the VirtIO tablet and keyboard for scroll tests.
The test viewer copies frames through a local Unix socket. Wall-clock
input-to-pixel samples include capture overhead and exclude WAN latency.

## Console regression test

Record free GPU MiB before boot. Use the disposable 1280x800 guest with
VirtIO tablet, Chrome displaying scroll-test.html at 100% zoom and a private
Unix VNC socket. From a scratch directory run
`bash /path/to/check-console.sh GPU_INDEX BASELINE_FREE_MIB QEMU_PID SOCKET`.
The test clicks the center, sends ten scrolls and saves scroll-frame.ppm.
It checks for pink canvas pixels and measures the first changed stripe.
Capture time is included. A slow VNC sampler cannot establish sub-20 ms
guest performance. The memory check requires QEMU to remain alive and
assumes stable unrelated GPU allocations. Verify per-process ownership
separately on shared hardware.

## GPU lifetime

The standalone runtime keeps Mesa EGL for QEMU display output and loads
NVIDIA Vulkan via the NVIDIA EGL ICD. Forcing Mesa EGL while using NVIDIA's
GLX ICD caused vkCreateInstance to fail with VK_ERROR_INCOMPATIBLE_DRIVER.
virgl-idle.patch destroys the host Vulkan allocator after its final mapping
is released. The next map initializes it again. Build against virglrenderer
1.2.0 with the distro prefix so the renderer can find its worker executable.

On the isolated Argon desktop, closing the viewer alone left Chrome's
mappings live. Quitting the test browser then returned GPU 7 to 8428 MiB
free with QEMU still running. This runtime does not quit applications
when a viewer disconnects. Do not treat viewer closure as guest teardown.

## Local SPICE measurements

Build the Dockerfile as pd-venus:local. Boot a disposable Argon image that
automatically opens scroll-test.html in Chrome at 1280×800 and 100% zoom.

    ./run-test.sh /absolute/path/to/disposable.raw 7 --spice

The SPICE socket stays inside the network-isolated container. A GLib client
sends ten wheel events after the page appears. The timer runs from input
submission until a changed stripe is readable in the client's primary surface.
This includes guest rendering, QEMU and local SPICE decoding. It excludes
WAN and web canvas presentation. Missing samples and any sample at or above
20 ms fail the test. This is a scrolling check only. Check WebGL pixels and
GPU release separately before promoting a build.

### Experimental QuartzCore readback

Run `./build-venus.sh /path/to/PureDarwin --quartz-frame` to also build
QuartzCore with direct GLES readback into a borrowed Wayland frame. The existing
DMA path takes priority. Unsupported sizes and formats use image readback.
Install only on a disposable guest. On Inspur, ten local SPICE wheel events
on the test page measured 850.52 ms median with this build. The traced baseline
was 820.95 ms. Neither run passed the 20 ms requirement. Keep this experiment
out of the default image.

### GPU-local CPU comparison

Use `./run-test.sh /path/to/disposable.raw 7 --spice --gpu-local` to run with
six vCPUs, a six-core CPU quota, and memory on the GPU's NUMA node. The test
uses one hardware thread per physical core in that node. This changes only the
test container. The guest disk must already contain the browser and test page.

On Inspur, the six-vCPU test with ANGLE Metal, software rasterization, GPU
vsync off and Mac overlays off measured 253.37–710.62 ms (481.55 ms median).
The three-vCPU test with the same Chrome flags measured 610.90 ms median.
Both CPU count and placement changed, so these results cannot isolate the
effect of NUMA placement. A display flush alone can precede the first changed
page pixels by hundreds of milliseconds. Use the SPICE stripe measurement.

### Direct tile composition experiment

Build with `./build-venus.sh /path/to/PureDarwin --quartz-tiles`. Install its
QuartzCore only in a disposable Argon guest and set `PD_TILES=1` in Chrome's
environment. Without that variable the existing render path stays active.
This variant is an alternative to --quartz-frame.

The experiment composites integer-aligned BGRA IOSurfaces into a borrowed
Wayland frame. It supports cropped tiles, rectangular clips, vertical flips,
solid backgrounds and premultiplied leaf opacity. Unsupported trees cancel
the borrowed frame and fall back to the existing renderer. Test visual
equivalence on more than the stripe page before considering any rollout.

On Inspur the ten local SPICE samples with leaf opacity ranged from 192.63
to 1022.63 ms, median 562.30 ms. All failed the 20 ms target. The variant
without leaf opacity measured 512.71 ms median. Host load varied. Neither
run demonstrates a latency improvement. Keep this out of the default image.

## AppKit input timing experiment

PureDarwin 2026.12.1 initializes NSEvent timestamps relative to 2001. Chrome
compares them with time since boot. To test with a common time base, run
`./build-event-clock.sh /path/to/PureDarwin /path/to/CoreServices` on Linux
with Nix, both pinned commits and the corecrypto submodule available.
Use the CoreServices binary from the test image at
`/System/Library/Frameworks/CoreServices.framework/Versions/A/CoreServices`.
Newer AppKit sources import symbols missing from this release and caused
loginwindow to crash on an isolated boot. Only test on a disposable copy.

The patch changes the event timestamp. The build also optimizes AppKit
with -O2. Neither change establishes a latency improvement. The first
six-vCPU run took 573.09 ms median over ten scrolls, 824.82 ms maximum.
Keep this experimental framework out of production.

The SPICE probe uses a local Unix socket. A damage notification can describe
a small rectangle or part of a single frame. The unchanged count measures
notifications before the stripe changes, not frames. A run passes only if
all ten wheel events change the test stripe in under 20 ms. This measures
through SPICE decoding and excludes browser painting and network transit.

### Sustained scrolling and GPU release

With Chrome focused on the test page and no other console users, run
`python3 spice-scroll.py /path/to/qemu.spice --samples 240 --interval 190`
on the host or inside a local SPICE client container. The test alternates
direction every 20 wheel events. It waits for a changed stripe before
starting the interval for the next event. Times include Chrome, guest
compositing and local SPICE delivery, excluding WAN and client display.
A complete run still exits nonzero if any sample exceeds 20 ms.

The watcher checks the host and the network namespace of hanasand_api.
For a separate test container, temporarily include both container names in
the space-separated PD_CONSOLE_CLIENTS service environment. Compare the
QEMU PID and virgl renderer children with NVIDIA process accounting during
the run and after the final client disconnects. The watcher closes the
managed Chrome profile after a three-second grace period and restores the
session on reconnect. Other profiles and applications are left alone.
