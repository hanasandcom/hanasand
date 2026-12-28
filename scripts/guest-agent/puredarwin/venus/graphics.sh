#!/bin/bash
set -euo pipefail
# Run against a stopped copy only. Leave its GPT and non-graphics files intact.
dev=${1:?ext4 loop device}
cd /usr/local/lib/hanasand/venus
sha256sum --quiet -c SHA256SUMS
dd if=esp of="$OLDPWD/root.img" bs=1M seek=1 count=64 conv=notrunc,fsync status=none
while read -r hash src; do
    [[ "$src" != esp ]] || continue
    dst=/${src#files/}
    debugfs -w -R "rm $dst" "$dev" 2>/dev/null || :
    debugfs -w -R "write $src $dst" "$dev"
    debugfs -w -R "set_inode_field $dst mode 0100755" "$dev"
    debugfs -R "cat $dst" "$dev" 2>/dev/null | cmp "$src" -
done < SHA256SUMS
