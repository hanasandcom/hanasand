# Argon Venus validation on Inspur

This is the standalone renderer test. It does not replace LXD, serve a public console or attach to a running disk.

Build with `docker build -t pd-venus:local .` here. The NVIDIA container runtime must supply graphics libraries for the chosen device. The host needs KVM, udmabuf, the NVIDIA ICD manifest and the corresponding DRM render node. Use a disposable raw disk exported from the approved Argon image. Run `./run-test.sh /absolute/path/to/test.raw 7` for GPU 7. The test boots without networking and discards disk writes. Exit 124 indicates the two-minute timeout, not a successful render.

Build pdvktri from the PureDarwin revision in the parent README. Generate the headers from src/Tools/pdvktri with `glslangValidator -V --vn tri_vert -o tri_vert.h tri.vert` and the corresponding frag command. Compile in an Argon SDK guest with Vulkan headers and `clang -I. pdvktri.c -lvulkan -o pdvktri`. Include that binary and test-render.sh in the disposable image and run `bash test-render.sh /pdvktri` from the serial console using bash. Verify the device, fence, pixel samples and coverage in the log. The driver may interpolate slightly differently, so inspect any checksum difference.

The first host blob (135168 bytes) returns EINVAL with a broken pipe when the renderer server is missing. The QEMU device and kernel can still advertise Venus. Installing virgl-server alongside the matching libvirglrenderer resolves the failure. Verify the guest render even when vulkaninfo lists the GPU.

A successful offscreen triangle does not demonstrate hardware compositing in Chrome, SPICE display support, LXD guest management or GPU release on console disconnect. Do not replace the production VM with this test launcher.
