#!/bin/bash
set -eu
cd "$(dirname "$0")"
vm=$1
[[ $vm =~ ^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$ ]]
test "$(lxc config get "$vm" user.hanasand.desktop)" = argon
plist=/System/Library/LaunchDaemons/com.hanasand.dns.plist
lxc file push --mode=0644 --uid=0 --gid=0 com.hanasand.dns.plist "$vm$plist"
lxc exec "$vm" -- /bin/sh -ec 'launchctl list | grep -q com.hanasand.dns || launchctl load "$1"' sh "$plist"
lxc exec "$vm" --mode=non-interactive -- /usr/bin/python3 - < spotlight.py
python3 dock-icons.py "$vm"
python3 install-videotoolbox.py "$vm"
lxc file push --mode=0755 --uid=0 --gid=0 chrome-launch.py "$vm/usr/local/bin/hanasand-chrome-launch"
if [[ -x hanasand-venus-check ]]; then
    lxc file push --mode=0755 --uid=0 --gid=0 hanasand-venus-check "$vm/usr/local/bin/hanasand-venus-check"
fi
lxc exec "$vm" --mode=non-interactive -- /usr/bin/python3 - < chrome.py
lxc config set "$vm" user.hanasand.chrome-session=enabled
