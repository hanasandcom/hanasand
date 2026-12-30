import {reportDomain} from '../../../../../components/ti/investigation'
import { hasSuspiciousFindings } from './presentation'
import { screenshot } from './reportAssessment'
import type { BrowserReport } from './reportTypes'

type Score = { vendorFlagged?: number; vendorTotal?: number; alertCount?: number; error?: string }
type RawTool = { toolAnalysis?: Score; error?: string }
type Turn = { finding?: string }
const count = (value?: number): value is number => Number.isSafeInteger(value) && Number(value) >= 0

// Saved interactive reports and unattended checks store scores in different places.
export function historyEntry(report: BrowserReport, turns: Turn[] = []) {
    const captures = report.captures || []
    const providers: Score[] = captures.flatMap(capture => {
        const tool = capture as RawTool
        return capture.kind === 'tool' && !tool.error && tool.toolAnalysis ? [tool.toolAnalysis] : []
    })
    providers.push(...(report.analystReport?.providerReports || []))
    let flagged, total, alerts
    for (const provider of providers) {
        if (provider.error) continue
        const { vendorFlagged, vendorTotal, alertCount } = provider
        if (count(vendorFlagged) && count(vendorTotal) && vendorTotal > 0 && vendorFlagged <= vendorTotal) {
            flagged = vendorFlagged
            total = vendorTotal
        }
        if (count(alertCount)) alerts = alertCount
    }
    const warning = hasSuspiciousFindings(report) || !!flagged || !!alerts ||
        /^(suspicious|malicious)\b/i.test(report.analystReport?.verdict || '')
    const preview = captures.filter(c => c.kind !== 'tool' && !c.frameQuality?.looksBlank && c.image).at(-1)
    const findings = turns.flatMap(turn => typeof turn?.finding === 'string' && turn.finding.trim() ? [turn.finding.trim()] : [])
    return {
        destination:reportDomain(report.finalUrl||report.target||''), flagged, total, alerts, warning, preview: screenshot(preview?.image),
        assessment: (report.assessment || report.analystReport?.verdict || report.analystSummary?.narrative || '').replace(/in this capture/gi,'during this run').slice(0, 320),
        finding: findings.at(-1)?.slice(0, 240), notes: findings.length,
    }
}
export type HistoryEntry = ReturnType<typeof historyEntry>

export function historyScores(current: HistoryEntry, previous?: HistoryEntry) {
    function change(value?: number, prior?: number) {
        return value === undefined || prior === undefined || value === prior ? '' : ' (' + (value > prior ? '+' : '−') + Math.abs(value-prior) + ')'
    }
    return [
        current.flagged !== undefined && 'VT ' + current.flagged + '/' + current.total + change(current.flagged, previous?.flagged),
        current.alerts !== undefined && 'urlquery ' + current.alerts + change(current.alerts, previous?.alerts),
    ].filter(Boolean).join(' · ')
}

export async function readHistoryEntry(endpoint: string, id: string, current: BrowserReport, signal: AbortSignal, request = fetch) {
    const url = new URL(endpoint, globalThis.location?.href)
    url.searchParams.set('run', id)
    const options: RequestInit = { credentials: 'include', cache: 'no-store', signal, redirect: 'error' }
    const report: BrowserReport = id === current.runId ? current : await request(url, options).then(response => {
        if (!response.ok) throw Error()
        return response.json()
    })
    // The results endpoint can return the latest run if an older run was removed.
    if (report.runId !== id) throw Error()
    const questions = new URL(url)
    questions.pathname = url.pathname.replace(/results\/[^/]+$/, 'runs/' + encodeURIComponent(id) + '/questions')
    questions.searchParams.delete('run')
    const turns = await request(questions, options).then(async response => {
        if (response.ok) return (await response.json()).turns
    }).catch(() => undefined)
    return historyEntry(report, Array.isArray(turns) ? turns : [])
}
