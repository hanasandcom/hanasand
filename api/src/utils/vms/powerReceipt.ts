// The host verifies the LXD transition before returning this receipt. The general
// status route also reports provisioning failures, even when the VM is running.
export function confirmedPowerState(receipt: Record<string, unknown>, name: string, expected: 'running' | 'stopped') {
    if (receipt.ok !== true || receipt.name !== name || typeof receipt.status !== 'string') return
    return receipt.status.trim().toLowerCase() === expected ? expected : undefined
}
