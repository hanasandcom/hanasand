#!/bin/sh
# One-way guest inventory. Never accept host commands or collect arguments/environment.
export PATH=/bin:/usr/bin:/sbin:/usr/sbin:/usr/local/bin
umask 077
cd /private/var/db || exit 1
while :; do
    {
        date +%s
        for path in /Applications/*.app /System/Library/LaunchDaemons/*.plist /Library/LaunchDaemons/*.plist; do
            [ -e "$path" ] && printf 'unit:%s\n' "${path##*/}"
        done
        for path in /bin/* /usr/bin/* /usr/local/bin/* /opt/homebrew/bin/* /nix/var/nix/profiles/default/bin/*; do
            [ -f "$path" ] && [ -x "$path" ] && printf 'exe:%s\n' "${path##*/}"
        done
        ps -A -o comm= | awk '{sub(/ .*/, "", $1); sub(/^.*\//, "", $1); if ($1 != "") print "run:" $1}'
        echo complete
    } > hanasand-inventory.next && mv -f hanasand-inventory.next hanasand-inventory
    sync
    sleep 30
done
