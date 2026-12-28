#!/bin/sh
# Run inside the Argon build guest in a copy of src/Frameworks/VideoToolbox
# from 88ed6a6069b28f8f06aabf3e61f2d757389d65d1 with vulkan/ and vk_video/
# headers from libvulkan-dev 1.3.275.0 beside the sources.
set -eu
target=/System/Library/Frameworks/VideoToolbox.framework/Versions/A/VideoToolbox
clang -I. -c VideoToolbox.c
clang -I. -c vt_vaapi.c
# Older Vulkan headers lack the extension name used for capability detection.
clang -I. '-DVK_KHR_VIDEO_DECODE_AV1_EXTENSION_NAME="VK_KHR_video_decode_av1"' -c vt_vulkan.c
clang -dynamiclib -compatibility_version 1.0 -current_version 1.0 \
    -install_name "$target" VideoToolbox.o vt_vaapi.o vt_vulkan.o \
    -framework CoreMedia -framework CoreVideo -framework CoreGraphics -framework CoreFoundation -o VideoToolbox
python3 - "$target" <<'PY'
import ctypes, subprocess, sys
def exports(path):
    lines = subprocess.check_output(['nm','-gU',path]).splitlines()
    return {line.split()[-1] for line in lines if line.strip()}
missing = exports(sys.argv[1]) - exports('./VideoToolbox')
if missing:
    raise SystemExit(f'Missing exports: {missing}')
lib = ctypes.CDLL('./VideoToolbox')
if not ctypes.c_void_p.in_dll(lib, 'kVTVideoEncoderSpecification_EncoderID').value:
    raise SystemExit('Missing encoder ID')
PY
