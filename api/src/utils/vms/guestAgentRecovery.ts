// Run inside the guest: LXD exec is unavailable precisely when the agent needs recovery.
export const agentCheck = `#!/bin/sh
set -eu
unit=lxd-agent.service
state=$(systemctl show "$unit" -p ActiveState --value)
case "$state" in
    activating|deactivating|reloading) exit 0 ;;
    active)
        # A disabled devlxd socket is valid. Probe only when the socket exists.
        if [ ! -S /dev/lxd/sock ] || ! command -v curl >/dev/null; then exit 0; fi
        for attempt in 1 2 3; do
            if curl -q --noproxy '*' --silent --max-time 3 --unix-socket /dev/lxd/sock -o /dev/null http://localhost/1.0; then
                exit 0
            fi
            sleep 2
        done
        ;;
    inactive|failed) ;;
    *) exit 0 ;;
esac
systemctl --no-block restart "$unit"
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

// Existing guests only need the timer once. Never overwrite a guest's own files.
export const installAgentRecovery = [
    'set -eu',
    'command -v systemctl >/dev/null || exit 0',
    'systemctl cat lxd-agent.service >/dev/null 2>&1 || exit 0',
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
