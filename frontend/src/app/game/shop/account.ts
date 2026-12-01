export type GameAccount =
    | { state: 'unlinked' }
    | { state: 'migration_pending' }
    | { state: 'linked', gold: number, gems: number }

/** Reject incomplete or unsafe balances instead of displaying a guessed value. */
export function parseGameAccount(value: unknown): GameAccount | null {
    if (!value || typeof value !== 'object') return null
    const account = value as Record<string, unknown>
    if (account.state === 'unlinked' || account.state === 'migration_pending') return { state: account.state }
    if (account.state !== 'linked' || !isBalance(account.gold) || !isBalance(account.gems)) return null
    return { state: 'linked', gold: account.gold, gems: account.gems }
}

function isBalance(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
