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
