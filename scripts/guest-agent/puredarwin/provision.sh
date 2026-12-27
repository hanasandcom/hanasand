#!/bin/bash
# Inspur's directory-backed LXD pool. Only personalize the trusted unbooted image.
set -euo pipefail
umask 077
export PATH=/usr/sbin:/usr/bin:/snap/bin
cd /usr/local/lib/hanasand
exec 9>/run/hanasand-pd-provision.lock
flock -n 9 || exit 0
fingerprint=$(cat puredarwin-image)
[[ $fingerprint =~ ^[0-9a-f]{64}$ ]]

prepare() (
    set -e
    name=$1
    [[ $name =~ ^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$ ]]
    test "$(lxc config get "$name" volatile.base_image)" = "$fingerprint"
    test "$(lxc config get "$name" volatile.apply_template)" = create
    test "$(lxc config get "$name" user.hanasand.desktop)" = argon
    test "$(lxc config get "$name" user.hanasand.lxd-agent)" = pending
    test "$(lxc list "$name" -c ns -fcsv | grep -Fx "$name,STOPPED")" = "$name,STOPPED"
    cd "/data/lxd/virtual-machines/$name"
    test "$(pwd -P)" = "/data/lxd/virtual-machines/$name"
    test -f root.img
    test ! -L root.img
    if fuser -s root.img; then exit 1; fi
    exec 8<>root.img
    flock -n 8
    dev=$(losetup --find --show --offset 68157440 --sizelimit 6442450944 root.img)
    trap 'losetup -d "$dev"' EXIT
    test "$(blkid -s LABEL -o value "$dev")" = darwin-ext4
    tune2fs -l "$dev" | grep -q '^Filesystem state: *clean$'
    /usr/local/lib/hanasand/pd-lxd-cert

    # The client private key stays on the host. Re-running verifies installed files.
    dir=/etc/hanasand-lxd
    if ! debugfs -R "stat $dir" "$dev" 2>/dev/null | grep -q '^Inode:'; then
        debugfs -w -R "mkdir $dir" "$dev"
    fi
    debugfs -w -R "set_inode_field $dir mode 040700" "$dev"
    put() {
        if ! debugfs -R "stat $dir/$2" "$dev" 2>/dev/null | grep -q '^Inode:'; then
            debugfs -w -R "write $1 $dir/$2" "$dev"
        fi
        debugfs -w -R "set_inode_field $dir/$2 mode 0100400" "$dev"
        debugfs -R "cat $dir/$2" "$dev" 2>/dev/null | cmp "$1" -
    }
    put agent-client.crt server.crt
    put agent.crt agent.crt
    put agent.key agent.key
    sync root.img
    losetup -d "$dev"
    trap - EXIT
    exec 8>&-
    lxc config set "$name" user.hanasand.lxd-agent=ready
)

for guest in $(lxc list status=stopped user.hanasand.lxd-agent=pending -fcsv -c n); do
    prepare "$guest"
done
