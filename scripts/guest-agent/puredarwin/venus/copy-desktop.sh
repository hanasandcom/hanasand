#!/bin/bash
# Run as root on Inspur with the original guest stopped. Preserve the source for rollback.
set -euo pipefail
umask 077
name=${1:?desktop}
[[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]{0,62}$ ]]
D=/var/lib/hanasand-pd
src=/data/lxd/virtual-machines/$name
dst=$D/storage-pools/pd/virtual-machines/$name
test ! -e "$dst"
test -f "$src/root.img"
! fuser -s "$src/root.img" || exit 1
lxc query "/1.0/instances/$name" | python3 -c '
import json,sys
v=json.load(sys.stdin)
c=v["config"]
assert v["status"]=="Stopped" and c["user.hanasand.desktop"]=="argon"
config={k:x for k,x in c.items() if k.startswith(("limits.","user.hanasand.","image.","security.agent."))}
config.update({"user.hanasand.runtime":"venus","security.secureboot":"false"})
root=dict(v["devices"]["root"],pool="pd")
nic=dict(type="nic",nictype="bridged",name="eth0",parent="lxdbr0",hwaddr=c["volatile.eth0.hwaddr"])
print(json.dumps(dict(name=v["name"],type="virtual-machine",source={"type":"none"},profiles=["default"],config=config,devices=dict(root=root,eth0=nic))))
' | curl -fsS --unix-socket "$D/unix.socket" --json @- localhost/1.0/instances | python3 -c 'import json,sys; print(json.load(sys.stdin)["operation"])' | (
    read -r op
    [[ $op == /1.0/operations/* ]]
    curl -fsS --unix-socket "$D/unix.socket" "localhost$op/wait?timeout=60" | python3 -c 'import json,sys;assert json.load(sys.stdin)["metadata"]["status"]=="Success"'
)
cd "$dst"
test "$(stat -c%s root.img)" = "$(stat -c%s "$src/root.img")"
dd if="$src/root.img" of=root.img bs=4M conv=sparse,notrunc,fsync status=none
for file in agent{,-client}.{crt,key}; do install -m600 "$src/$file" "$file"; done
dev=$(losetup --find --show --offset 68157440 --sizelimit 6442450944 root.img)
trap 'losetup -d "$dev"' EXIT
test "$(blkid -s LABEL -o value "$dev")" = darwin-ext4
tune2fs -l "$dev" | grep '^Filesystem state: *clean$'
/usr/local/lib/hanasand/venus/graphics.sh "$dev"
sync root.img
