#!/bin/bash
# Use only on stopped Argon guests with a clean filesystem and offline backup.
set -euo pipefail
name=${1:?instance required}
[[ $name =~ ^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$ ]]
cd "$(dirname "$0")"
disk=/data/lxd/virtual-machines/$name/root.img
test -f "$disk"
command -v fuser >/dev/null
if fuser -s "$disk"; then echo 'Disk in use'; exit 1; fi
test "$(lxc list --format csv -c ns | awk -F, -v n="$name" '$1==n {print $2}')" = STOPPED
test "$(lxc config get "$name" image.os)" = PureDarwin
exec 8<>"$disk"
flock -n 8
dev=$(losetup --find --show --offset 68157440 --sizelimit 6442450944 "$disk")
trap 'losetup -d "$dev"' EXIT
test "$(blkid -s LABEL -o value "$dev")" = darwin-ext4
tune2fs -l "$dev" | grep -q '^Filesystem state: *clean$'
put() {
    if ! debugfs -R "stat $2" "$dev" 2>&1 | grep -q '^Inode:'; then
        debugfs -w -R "write $1 $2" "$dev"
    fi
    debugfs -R "cat $2" "$dev" 2>/dev/null | cmp "$1" -
}
put argon.sh /usr/local/bin/hanasand-inventory.sh
put com.hanasand.inventory.plist /System/Library/LaunchDaemons/com.hanasand.inventory.plist
