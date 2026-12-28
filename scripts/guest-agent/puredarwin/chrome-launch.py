#!/usr/bin/python3 -I
"""Select the tested Venus path only when presentation works on this boot."""
import hashlib
import os
from pathlib import Path
import subprocess

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROBE = "/usr/local/bin/hanasand-venus-check"
DRIVERS = {
    "/usr/lib/libLLVMDrivers.dylib": "0a4f6d46f3a90335e9fb345367928ae62ed3932bc7e297387fc0282ddc6a038a",
    "/usr/lib/libvulkan_virtio.dylib": "7c4159103b4a619e7bf69e83598ade930c45d11fa502d92b58f9221d07262510",
    "/System/Library/Frameworks/Metal.framework/Versions/A/Metal":
        "f00f165d72caec13f3059cea666e62961122aea8640aa3c6b9c09840672aee59",
}
VENUS = dict(VK_DRIVER_FILES="/usr/share/vulkan/icd.d/virtio_icd.x86_64.json", PDMTL_PACE="0")


def available():
    try:
        for path, expected in DRIVERS.items():
            with open(path, "rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                    return False
        return subprocess.run([PROBE], env={**os.environ, **VENUS}, timeout=5,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


if __name__ == "__main__":
    import sys
    args = [CHROME, "--no-first-run", "--disable-smooth-scrolling"]
    if available():
        # Avoid overlay animation frames delaying page movement on PureDarwin.
        os.environ.setdefault("PD_SCROLLER_STYLE", "legacy")
        os.environ.update(VENUS)
        args.extend(["--disable-mac-overlays", "--disable-gpu-vsync", "--disable-frame-rate-limit",
                     "--disable-gpu-rasterization", "--enable-gpu", "--use-angle=metal"])
    else:
        args.extend(["--disable-gpu", "--disable-gpu-compositing"])
    if (Path.home() / "Library/Caches/.hanasand-restore-chrome").exists():
        args.append("--restore-last-session")
    os.execv(CHROME, [*args, "--", *sys.argv[1:]])
