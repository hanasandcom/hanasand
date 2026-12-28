# PureDarwin desktop damage tracking

Run bash build-windowserver.sh /path/to/PureDarwin from this directory
on Linux with Nix. The two outputs are for disposable VirtIO desktops.
Keep the stock system and EFI kernel for rollback. Supply the IOVirtIOGPU.kext
directory and an export of the guest's original EFI kernel as the final two
arguments to release.py. It checks that the existing collection can be
reproduced before substituting the driver. VGA guests do not use this driver.

On the 1280x800 6-vCPU test image, ten wheel events reduced VirtIO flush
volume from 43,200 rows to 9,604. The comparison used the release WindowServer
sources with SDK 88ed6a6069b28f8f06aabf3e61f2d757389d65d1 and release kernel.
The script pins both builds to release sources. Measure wheel to changed
page pixels over local SPICE, ignoring invalidations outside the page stripe.
The median stayed near 559 ms until switching Chrome to persistent scrollbars
(215 ms). The launcher change is independent of the driver and WindowServer.

Apply persistent scrollbars only when the Venus presentation probe succeeds.
The software renderer failed to repaint reliably in two isolated tests.

## Combined presentation path

In a disposable six-vCPU QEMU guest with the VirtIO kernel, WindowServer
damage tracking and the direct tile QuartzCore build, Chrome with Venus
and persistent scrollbars measured 129.38 ms median, 299.06 ms worst over
ten local SPICE scrolls. The fastest was 91.93 ms. The first QEMU flush
arrived after 63 to 261 ms. This is a synthetic page test, not a production
latency guarantee or validation of arbitrary layer trees.

The launcher only enables PD_TILES for the exact tested framework pair
after the Venus presentation probe succeeds. A successful guest boot
on virtio-gpu-pci alone does not provide Venus. The 2D trial did not
repaint after the first wheel input. Do not select it as a GL substitute.

## Event-driven SPICE on the GPU test backend

Build the existing Venus runtime first, then build the KVM-only QEMU variant.

```sh
docker build -t pd-venus:local .
docker build -f Dockerfile.qemu -t pd-venus:damage-10.2.1 .
bash run-test.sh /path/to/disposable.raw 7 --spice --gpu-local --push-display
```

The variant uses Ubuntu's patched QEMU source and the same VirGL renderer
as the base image. PD_SPICE_PUSH is scoped to that image. The regular
listener still handles polled devices and queued updates. Contiguous
scroll damage is submitted in one draw command. Small or merged dirty
regions use QEMU's original comparison path. The SPICE mirror must
stay current so subsequent partial changes compare against the right image.

This container runs a standalone test. It does not replace the QEMU
binary inside the LXD snap. Do not mount a live volume into it. Before
switching a host, verify the LXD-generated memory configuration, EGL
render node, guest exec and SPICE access, plus V100 release on disconnect.

The guest build now also emits neuswc. Its CPU presenter compares the
acquired VirtIO RAM mapping directly and keeps the existing shadow path
for other framebuffer types. Only use the matched kernel and compositor.
The horizontal copy shortcut preserves the original blend path on every
row intersecting the cursor.

Measured on Inspur with QEMU 1:10.2.1+ds-1ubuntu3.4, six vCPUs, V100,
1280 by 800, ten wheel inputs per configuration before changing neuswc.
The original median was 129.38 ms. Push updates measured 115.73 ms median
and 170.59 ms maximum. Forcing LZ measured 132.51 ms median and 212.10 ms
maximum. These are local SPICE client samples. They exclude the network
and browser paint. All three runs exceeded the 20 ms limit.

The EGL path reads only the damaged rectangle for matching, unscaled
framebuffers without a cursor texture or DMA-BUF. Other cases retain
the original full update. The patched compositor and push path measured
118.94 ms median. Adding partial EGL readback measured 118.90 ms median
and 184.51 ms maximum. Most wheel updates covered nearly the entire
display. This change targets small updates and does not resolve scrolling.

With four llvmpipe threads in the push profile the same ten inputs
measured 111.19 ms median and 187.59 ms maximum. The median interval
from QEMU wheel event to first large resource flush was 96.3 ms.
The remaining time per sample had a median of 15.3 ms, including client
input dispatch. Trace timestamps are approximate.

## LXD display topology check

    bash run-test.sh /path/to/disposable.raw 7 --spice --gpu-local --push-display --lxd-layout

This profile exercises a six-core Q35 machine with a single shared memfd
NUMA node and a dedicated PCIe root port for the Venus GPU. It leaves
host NUMA placement to the GPU-local container. It does not run snap
confinement, LXD guest exec, or the production console proxy.

A replay of the corresponding LXD QEMU sections on Inspur with the staged
backend measured 103.41 ms median and 515.65 ms maximum across ten local
SPICE wheel inputs. The median time to the first large flush was 89.8 ms.
The guest test invoked the Chrome close script on a timer, independently
of the console watcher. Check disconnect separately with a real LXD VM.

## CoreVideo clock experiment

Run `bash build-corevideo-clock.sh /path/to/prepared-venus-tree` with
GNU patch, tar and Nix. Use the same prepared source tree as the guest.
The output is a Nix store path. Only substitute the CoreVideo executable
in a disposable image. This changes the display link clock for all guest
applications and skips callbacks for past deadlines.

Inspur, ten local SPICE scrolls per boot, same disk and Chrome launcher,
six vCPUs, Q35 PCIe profile, 1280 by 800, December 28, 2026.

| Clock | Median | Maximum |
| --- | ---: | ---: |
| 120 Hz with missed ticks skipped | 93.09 ms | 300.73 ms |
| Original 60 Hz | 100.38 ms | 262.36 ms |

Host load varied across boots. Neither run passed the 20 ms threshold.
The patched build still took a median 79.6 ms from QEMU wheel input to
the first large display flush. The display clock alone cannot account
for that interval. Keep this test out of the image provisioning path.

## Native Venus runtime on Inspur

Run `sudo bash install-venus-runtime.sh IMAGE_ID` on the target host with
the full immutable sha256 ID of the locally verified QEMU image. This
copies binaries and graphics libraries into a new versioned directory
under /var/snap/lxd/common/hanasand-venus. The last output line is the
installation path. No global loader or default LXD binary is changed.

Use bin/venus-qemu only with the matching guest kernel, shared memory
and VirtIO GPU configuration. Restrict the process to the selected render
node and NVIDIA device, KVM, udmabuf and vsock. Use a private SPICE
socket. The GBM backend and DRI drivers must come from the same Mesa
build. Mixing host Mesa 25 with the packaged Mesa 26 crashed at startup.

The native test with LXD firmware reported guest metrics and executed
uname over authenticated vsock. Ten local SPICE scrolls measured 166.41 ms
median. The test guest closed Chrome on a timer. NVIDIA contexts cleared
while QEMU was still running. This does not test an LXD-managed disconnect.
