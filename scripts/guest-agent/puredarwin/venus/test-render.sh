#!/bin/bash
# Run inside a disposable Argon guest with pdvktri built from src/Tools/pdvktri.
set -euo pipefail
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/virtio_icd.x86_64.json
test -r "$VK_DRIVER_FILES"
result=$("${1:-pdvktri}")
printf '%s\n' "$result"
grep -Fq 'device Virtio-GPU Venus (Tesla V100' <<<"$result"
grep -qx 'pdvktri: PASS' <<<"$result"
