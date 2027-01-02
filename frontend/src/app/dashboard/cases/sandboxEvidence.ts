import { investigationDomain } from '@/components/ti/investigation'

const fields = ['requests', 'screenshots', 'downloads'] as const
function indicator(value: string) {
    if (/^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value)) return value.toLowerCase()
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value) && value.split('.').every(v => Number(v) <= 255 && String(Number(v)) === v)) return value
    if (/^[a-f0-9:]+$/i.test(value) && value.includes(':')) {
        try { return new URL('https://[' + value + ']').hostname.slice(1,-1) } catch { return '' }
    }
    return investigationDomain(value)
}

export function sandboxEvidence(params?: Pick<URLSearchParams,'get'> | null) {
    if (params?.get('source') !== 'sandbox') return
    const subject = indicator(params.get('investigate') || '')
    if (!subject) return
    const counts = fields.flatMap(key => {
        const value = params.get(key)
        return value && /^(0|[1-9]\d{0,8})$/.test(value) ? [value + ' ' + key] : []
    })
    const summary = ['Sandbox', subject, ...counts].join(' · ')
    const peer = investigationDomain(params.get('peer') || '')
    const signal = params.get('signal')
    const observed = params.get('observed') || ''
    if (!peer || peer === subject || !investigationDomain(subject) || !['file', 'script'].includes(signal || '')) return { subject, summary }
    const date = /^\d{4}-\d{2}-\d{2}$/.test(observed) && Number.isFinite(Date.parse(observed)) &&
        new Date(observed).toISOString().slice(0, 10) === observed ? ' · ' + observed : ''
    const note = signal === 'file' ? 'Same flagged download' : 'Matching script and redirect'
    return { subject, summary: summary + '\nSandbox · ' + peer + '\n' + note + date }
}

// Only validated metadata is exported. Case notes, paths, tokens and identities stay in the workspace.
export function evidenceRows(notes: (string | undefined)[]) {
    return [...new Set(notes.flatMap(note => {
        const [prefix, raw, ...counts] = note?.split('\n')[0]?.split(' · ') || []
        const subject = indicator(raw || '')
        if (prefix !== 'Sandbox' || !subject) return []
        const valid = counts.filter(v => /^(0|[1-9]\d{0,8}) (requests|screenshots|downloads)$/.test(v))
        return [['Sandbox',subject,...valid].join(' · ')]
    }))]
}
