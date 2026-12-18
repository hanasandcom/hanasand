// Count workloads on the target. Never forward service names or command output to chat.
export const workloadProbe = `set -eu
containers=0
if command -v docker >/dev/null 2>&1; then
    ids=$(docker ps -q) || ids=$(sudo -n docker ps -q)
    containers=$(printf '%s\\n' "$ids" | awk 'NF {n++} END {print n+0}')
fi
units=$(systemctl list-units --type=service --state=running --plain --no-legend --no-pager)
[ -n "$units" ] || exit 1
services=0
for unit in $(printf '%s\\n' "$units" | awk '{print $1}'); do
    case "$unit" in
        docker.service|containerd.service|ssh.service|sshd.service|systemd-*|snap.lxd.*|user@*) continue ;;
    esac
    if [ -f "/etc/systemd/system/$unit" ]; then
        services=$((services+1))
    else
        case "$unit" in
            nginx*|openresty*|postgres*|mysql*|mariadb*|redis*|apache*|caddy*|haproxy*|mongod*|rabbitmq*|memcached*|php*-fpm*) services=$((services+1)) ;;
        esac
    fi
done
echo "$((services+containers))"`

export function serviceCount(output: string) {
    if (!/^\d{1,9}$/.test(output)) throw new Error('Cannot verify running services.')
    return Number(output)
}

export function powerDecision(impact: { runningVmCount: number; unverifiedVmCount: number; runningServiceCount: number },
    confirmation?: Record<string, unknown>, displayName?: string) {
    if (impact.unverifiedVmCount) return 'unverified'
    if (!impact.runningVmCount && !impact.runningServiceCount) return 'dispatch'
    if (!confirmation || !displayName || confirmation.confirmedImpact !== true || confirmation.confirmation !== displayName) return 'confirm'
    return confirmation.runningVmCount === impact.runningVmCount && confirmation.unverifiedVmCount === 0
        && confirmation.runningServiceCount === impact.runningServiceCount ? 'dispatch' : 'changed'
}
