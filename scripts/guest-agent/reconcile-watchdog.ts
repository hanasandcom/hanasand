// Emit a guest-side rollout for an existing Linux VM. From the application root:
// bun scripts/guest-agent/reconcile-watchdog.ts | lxc exec VM --mode=non-interactive -- sh -se
import { agentRecoveryFiles, installAgentRecovery } from '../../api/src/utils/vms/guestAgentRecovery'

const checks = agentRecoveryFiles.map(({ path, content }) => {
    const hash = new Bun.CryptoHasher('sha256').update(content).digest('hex')
    return `test ! -L ${path}
printf '%s  %s\\n' ${hash} ${path} | sha256sum --check -`
}).join('\n')

console.log(`set -eu
agent_id() { systemctl show lxd-agent.service -p InvocationID --value; }
last_check() { systemctl show hanasand-agent-check.service -p ExecMainExitTimestampMonotonic --value; }
systemctl is-active --quiet lxd-agent.service
before=$(agent_id)
test -n "$before"
# Isolate the installer's early exit for an already enabled timer.
(
${installAgentRecovery}
)
${checks}
systemctl is-active --quiet hanasand-agent-check.timer
previous=$(last_check)
deadline=$(($(date +%s) + 85))
for cycle in 1 2; do
    while test "$(last_check)" = "$previous"; do
        test "$(date +%s)" -lt "$deadline" || { echo 'Watchdog did not run in time' >&2; exit 1; }
        sleep 1
    done
    previous=$(last_check)
    test "$(systemctl show hanasand-agent-check.service -p Result --value)" = success
    systemctl is-active --quiet lxd-agent.service
    test "$(agent_id)" = "$before"
    echo "Watchdog cycle $cycle passed with the same agent and exec session"
done`)
