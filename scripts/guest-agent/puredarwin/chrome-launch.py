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
TILE_LIBRARIES = {
    "/System/Library/Frameworks/QuartzCore.framework/Versions/A/QuartzCore":
        "ff7ab4854f84827e3500eec12cea8517db3db117a943397c91ae2d4778cd19d8",
    "/usr/lib/libWindowServer.dylib": "37ea4e9a2a35b36840d183f1de340dff6a7aa46a5abbfe34a45293d5976fc4d3",
}
# Keep the short-lived probe and Chrome on the same Venus submission path.
# Multiple rings with asynchronous fence feedback produced renderer CS errors.
VENUS = dict(VN_PERF="no_fence_feedback,no_multi_ring",
             VK_DRIVER_FILES="/usr/share/vulkan/icd.d/virtio_icd.x86_64.json", PDMTL_PACE="0")


def matches(libraries):
    try:
        for path, expected in libraries.items():
            with open(path, "rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                    return False
        return True
    except OSError:
        return False


def available():
    if not matches(DRIVERS):
        return False
    try:
        return subprocess.run([PROBE], env={**os.environ, **VENUS}, timeout=5,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


if __name__ == "__main__":
    import sys
    args = [CHROME, "--no-first-run", "--disable-smooth-scrolling"]
    os.environ.pop("PD_TILES", None)
    if available():
        if matches(TILE_LIBRARIES):
            os.environ["PD_TILES"] = "1"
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
