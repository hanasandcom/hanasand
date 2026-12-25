#!/usr/bin/env bash
# Run as hanasand on an Ubuntu amd64 LXD host: bash api/scripts/seed-vm-apt-cache.sh noble [nginx curl ...]
# Only complete, authenticated artifacts are published. Guests never see apt state or temporary files.
set -euo pipefail
umask 022
release=${1:-noble}
if (( $# )); then shift; fi
case "$release" in jammy|noble|resolute) ;; *) echo "Expected jammy, noble or resolute." >&2; exit 2 ;; esac
[[ $(id -un) == hanasand && $(dpkg --print-architecture) == amd64 && -r /usr/share/keyrings/ubuntu-archive-keyring.gpg ]]
if (( ! $# )); then
    set -- nginx curl ca-certificates unzip python3 python3-pip python3-venv postgresql postgresql-contrib mysql-server redis-server sqlite3 rustc cargo ruby ruby-dev build-essential golang-go php-cli php-curl php-mbstring php-xml composer jq tar iproute2
fi
for package in "$@"; do
    [[ $package =~ ^[a-z0-9][a-z0-9.+-]*$ && $package != *- ]] || { echo 'Use exact archive package names.' >&2; exit 2; }
done
base=/home/hanasand/.cache
cache=$base/hanasand-vm-apt
mkdir -p "$base"
exec 9>"$base/hanasand-apt-cache.lock"
flock -n 9 || { echo 'A cache refresh is already running.' >&2; exit 1; }
work=$(mktemp -d "$base/hanasand-apt-seed.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
chmod 0755 "$work"
mkdir -p "$work"/{lists/partial,archives/partial,empty}
touch "$work/status"
install -m 0644 "$(dirname "${BASH_SOURCE[0]}")/../src/utils/vms/nginx-signing.asc" "$work/nginx.asc"
printf '%s  %s\n' 55385da31d198fa6a5012d40ae98ecb272a6c4e8fffffba94719ffd3e87de37a "$work/nginx.asc" | sha256sum --check
cat >"$work/sources.list" <<SOURCES
deb [arch=amd64 signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://archive.ubuntu.com/ubuntu $release main universe
deb [arch=amd64 signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://archive.ubuntu.com/ubuntu $release-updates main universe
deb [arch=amd64 signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://security.ubuntu.com/ubuntu $release-security main universe
deb [arch=amd64 signed-by=$work/nginx.asc] https://nginx.org/packages/ubuntu $release nginx
SOURCES
printf 'Package: nginx\nPin: origin nginx.org\nPin-Priority: 900\n' > "$work/preferences"
# Disable host hooks and resolve against an empty package database, including dependencies
# already installed on the host. No guest package is installed or executed by this script.
cat >"$work/apt.conf" <<CONFIG
Dir::Etc::parts "$work/empty";
Dir::Etc::main "/dev/null";
Dir::Etc::sourcelist "$work/sources.list";
Dir::Etc::sourceparts "$work/empty";
Dir::Etc::preferences "$work/preferences";
Dir::Etc::preferencesparts "$work/empty";
Dir::Etc::netrc "/dev/null";
Dir::Etc::netrcparts "$work/empty";
Dir::State "$work";
Dir::State::status "$work/status";
Dir::Cache "$work";
Dir::Log "$work";
Acquire::Languages "none";
Acquire::Retries "3";
Acquire::https::Timeout "30";
CONFIG
export APT_CONFIG="$work/apt.conf"
apt-get --error-on=any update -qq
apt-get --download-only --no-install-recommends -y install "$@"
install -d -m 0755 "$cache" "$cache/sha256"
for deb in "$work"/archives/*.deb; do
    digest=$(sha256sum "$deb")
    # APT can preserve the remote package's original publication date.
    touch "$deb"
    chmod 0644 "$deb"
    mv -fT -- "$deb" "$cache/sha256/${digest%% *}"
done
mv -fT -- "$work/nginx.asc" "$cache/nginx.asc"
# Expired files are harmless cache misses. Keep artifacts shared across Ubuntu releases.
find "$cache/sha256" -type f -mtime +30 -delete
du -sh "$cache"
