// LXD's guest agent mounts directory disks via virtiofs or 9p. Never expose the
// host's general apt cache, package lists, configuration or credentials.
const guestPath = '/mnt/hanasand-apt-cache'

export function ubuntuAptCacheDevice(os: string, enabled = process.env.VM_APT_CACHE_ENABLED) {
    if (enabled !== 'true' || !os.startsWith('ubuntu-')) return {}
    return {
        'apt-cache': {
            type: 'disk', source: '/home/hanasand/.cache/hanasand-vm-apt',
            path: guestPath, readonly: 'true', required: 'false',
        },
    }
}

// Only stage the exact archives selected by the guest's own authenticated APT
// indexes. A missing mount, lock contention, stale digest or I/O failure leaves
// normal network downloads available. Never run a cached installer directly.
export const aptCacheSetup = `
apt_cache_root='${guestPath}'
stage_cached_archives() {
  [[ -d "$apt_cache_root/sha256" ]] || return 0
  local uri filename size checksum digest cached tmp count=0
  while read -r uri filename size checksum; do
    [[ "$checksum" =~ ^SHA256:([0-9a-f]{64})$ ]] || continue
    digest=\${BASH_REMATCH[1]}
    [[ "$filename" =~ ^[a-z0-9][a-zA-Z0-9_.+%:~-]*[.]deb$ ]] || continue
    cached="$apt_cache_root/sha256/$digest"
    [[ -f "$cached" ]] || continue
    tmp="$(mktemp /var/cache/apt/archives/hanasand.XXXXXXXX)" || break
    if cp -- "$cached" "$tmp" && printf '%s  %s\\n' "$digest" "$tmp" | sha256sum --check --status &&
       chmod 0644 "$tmp" && mv -fT -- "$tmp" "/var/cache/apt/archives/$filename"; then
      count=$((count + 1))
    else
      rm -f -- "$tmp"
    fi
  done < <(run_bounded 30 apt-get -o Acquire::ForceHash=SHA256 --print-uris --no-install-recommends -y install "$@")
  printf 'Reused %s verified package archives.\\n' "$count"
}
`
