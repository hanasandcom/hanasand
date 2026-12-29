import type { OrganizationMember } from '../types/organization'

function email(value: unknown) {
    if (typeof value !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(value.trim())) throw new Error('Invalid email')
    return value.trim().toLowerCase()
}

export function compareDirectory(data: unknown, members: OrganizationMember[]) {
    const list = data as { Resources?: unknown[], totalResults?: number, startIndex?: number }
    if (!Array.isArray(list?.Resources) || !list.Resources.length || list.totalResults !== list.Resources.length ||
        (list.startIndex ?? 1) !== 1) throw new Error('Incomplete list')
    const accounts = new Map<string, boolean>()
    for (const value of list.Resources) {
        const user = value as { emails?: { value: string, primary?: boolean }[], active?: boolean, userName?: string }
        if (typeof user?.active !== 'boolean') throw new Error('Missing status')
        const emails = user.emails ?? []
        const primary = emails.length > 1 ? emails.filter(item => item.primary === true) : emails
        if (emails.length && primary.length !== 1) throw new Error('Ambiguous email')
        const address = email(primary[0]?.value ?? user.userName)
        if (accounts.has(address)) throw new Error('Duplicate account')
        accounts.set(address, user.active)
    }
    const rows: string[] = []
    const known = new Set<string>()
    for (const member of members) {
        if (!member.email) { rows.push('One member has no email to compare.'); continue }
        const address = email(member.email)
        known.add(address)
        if (!accounts.has(address)) rows.push(address + ' — absent from directory')
        else if (accounts.get(address) !== (member.status === 'active')) rows.push(address + ' — access status differs')
    }
    for (const [address, active] of accounts) {
        if (active && !known.has(address)) rows.push(address + ' — active in directory only')
    }
    return rows
}
