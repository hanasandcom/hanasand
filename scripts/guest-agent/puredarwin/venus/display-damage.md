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
