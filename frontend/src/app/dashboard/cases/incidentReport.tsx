import { Download, Globe } from 'lucide-react'
import { reportDomain } from '@/components/ti/investigation'
import type { MonitoringCase } from './monitoringCaseTypes'

export function incidentReport(item: MonitoringCase) {
    const events = item.events || []
    return [
        item.title, item.id, [item.status, item.severity, item.lastSeenAt].filter(Boolean).join(' · '),
        item.summary, '', 'Evidence', `${events.length} loaded runs of ${item.eventTotal ?? item.occurrences} reported`,
        ...events.map(e => [e.startedAt, e.id, e.outcome, e.durationMs == null ? '' : e.durationMs + ' ms', e.message].filter(Boolean).join(' · ')),
        '', 'Related checks', ...(item.relatedChecks || []).map(c => [c.completedAt,c.name,c.outcome,c.message].filter(Boolean).join(' · ')),
        '', 'Case history', ...item.history.map(h => [h.at,h.action,h.toStatus,h.toSeverity].filter(Boolean).join(' · ')),
        '', item.resolution?.note,
    ].join('\n').replace(/https?:\/\/[^\s]+/gi, value => reportDomain(value) || '[private URL]')
}

export default function IncidentReport({ item }: { item: MonitoringCase }) {
    const domain = reportDomain(item.currentCheck?.endpoint || '')
    function download() {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([incidentReport(item)], { type:'text/plain;charset=utf-8' }))
        link.download = 'incident-' + item.id.replace(/[^a-z0-9_-]/gi,'') + '.txt'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
    return <div className='flex flex-wrap items-center gap-4 px-5 py-3 text-sm text-ui-muted'>
        <button type='button' onClick={download} className='flex items-center gap-2 hover:text-ui-text'>
            <Download size={15}/>Export report · {item.events?.length || 0} loaded runs
        </button>
        {domain && <a href={'/sandbox?domain='+domain} className='flex items-center gap-2 hover:text-ui-text'>
            <Globe size={15}/>Review {domain} in Sandbox
        </a>}
    </div>
}
