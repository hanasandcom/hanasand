// Run inside the guest: LXD exec is unavailable precisely when the agent needs recovery.
export const agentCheck = `#!/bin/sh
set -eu
unit=lxd-agent.service
state=$(systemctl show "$unit" -p ActiveState --value)
# devlxd depends on the host database. A slow response must never kill exec sessions.
# start is harmless if the agent recovered between show and start.
case "$state" in
    inactive|failed) systemctl --no-block --job-mode=fail start "$unit" ;;
esac
`

export const agentRecoveryFiles = [
    { path: '/usr/local/sbin/hanasand-agent-check', permissions: '0755', content: agentCheck },
    { path: '/etc/systemd/system/hanasand-agent-check.service', permissions: '0644', content: `[Unit]
Description=Check LXD guest agent
ConditionVirtualization=vm
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/hanasand-agent-check
TimeoutStartSec=25
` },
    { path: '/etc/systemd/system/hanasand-agent-check.timer', permissions: '0644', content: `[Unit]
Description=Check LXD guest agent every 30 seconds
[Timer]
OnBootSec=45s
OnUnitInactiveSec=30s
AccuracySec=2s
[Install]
WantedBy=timers.target
` },
].map(file => ({ ...file, owner: 'root:root' }))

export const enableAgentRecovery = 'if command -v systemctl >/dev/null && systemctl cat lxd-agent.service >/dev/null 2>&1; then systemctl daemon-reload && systemctl enable --now hanasand-agent-check.timer; fi'

// Upgrade only the exact socket-probing script previously shipped by Hanasand.
const upgradeAgentCheck = `check=${agentRecoveryFiles[0].path}
if [ -f "$check" ] && [ ! -L "$check" ] &&
    printf '%s  %s\\n' 0ea068104a63f8cadca1b2e1a48d6b390e2fe4a920a2f0f12f08c65b04b97323 "$check" | sha256sum -c --status -; then
    tmp=$(mktemp "$check.XXXXXX")
    trap 'rm -f "$tmp"' EXIT
    cat > "$tmp" <<'END_OF_CHECK'
${agentCheck}END_OF_CHECK
    chmod 0755 "$tmp"
    mv -f "$tmp" "$check"
fi`

export const installAgentRecovery = [
    'set -eu',
    'command -v systemctl >/dev/null || exit 0',
    'systemctl cat lxd-agent.service >/dev/null 2>&1 || exit 0',
    upgradeAgentCheck,
    'systemctl is-enabled --quiet hanasand-agent-check.timer && systemctl is-active --quiet hanasand-agent-check.timer && exit 0',
    ...agentRecoveryFiles.map(file => `if [ ! -e ${file.path} ]; then
install -D -m ${file.permissions} /dev/null ${file.path}
cat > ${file.path} <<'END_OF_UNIT'
${file.content}END_OF_UNIT
else
cmp -s ${file.path} - <<'END_OF_UNIT'
${file.content}END_OF_UNIT
fi`),
    enableAgentRecovery,
].join('\n')
