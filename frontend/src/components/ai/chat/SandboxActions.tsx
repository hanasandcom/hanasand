import { useState, useRef, useEffect } from 'react'
import { Shield, History, ExternalLink } from 'lucide-react'
import { useQuickLookup } from '@/app/sandbox/_browser/browser/components/QuickLookup'
import { getOrCreateBrowserClientId } from '@/app/sandbox/_browser/browser/browserClientId'
import { fetchPagedBrowserHistory, type PagedBrowserHistoryRun } from '@/app/sandbox/_browser/browser/historyApi'
import { reportDomain } from '@/components/ti/investigation'
import { sandboxTarget } from '../workbench/sandboxRequest'

export function SandboxActions({prompt}: {prompt: string}) {
    const url = sandboxTarget(prompt)
    return url ? <Actions key={url} url={url}/> : null
}

function Actions({url}: {url: string}) {
    const host = new URL(url).hostname
    const href = '/sandbox?domain=' + encodeURIComponent(host)
    const lookup = useQuickLookup(url, () => window.location.assign(href))
    const [runs,setRuns] = useState<PagedBrowserHistoryRun[] | 'loading' | 'error'>()
    const pending = useRef<AbortController | null>(null)
    useEffect(() => () => pending.current?.abort(), [])
    async function history() {
        pending.current?.abort()
        if (runs && runs !== 'error') return setRuns(undefined)
        const controller = new AbortController()
        pending.current = controller
        setRuns('loading')
        try {
            const data = await fetchPagedBrowserHistory(getOrCreateBrowserClientId(), 0, controller.signal)
            if (!controller.signal.aborted) setRuns(data.runs.filter(r => reportDomain(r.target) === host).slice(0, 4))
        } catch {
            if (!controller.signal.aborted) setRuns('error')
        }
    }
    return <div className='ml-auto mt-1 max-w-sm'>
        <div className='flex items-center justify-end gap-1 text-xs text-ui-muted'>
            <Shield size={14} className='shrink-0'/><span className='truncate'>{host}</span>
            {lookup.button}
            <button type='button' aria-label='Recent Sandbox reports' title='Recent Sandbox reports' aria-expanded={Boolean(runs)} onClick={history}
                className='grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ui-raised hover:text-ui-text'><History size={16}/></button>
            <a href={href} title='Open in Sandbox' aria-label='Open in Sandbox' className='grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ui-raised hover:text-ui-text'><ExternalLink size={16}/></a>
        </div>
        {lookup.panel}
        {runs && <div role='status' className='grid gap-1 rounded-xl bg-ui-panel p-3 text-xs text-ui-muted'>
            {runs==='loading'?'Loading…':runs==='error'?'History unavailable.':!runs.length?'No recent reports.':
                runs.map(run=><a key={run.id} className='flex justify-between gap-2 py-1 hover:text-ui-text' href={'/sandbox/'+encodeURIComponent(run.resultId)+'?run='+encodeURIComponent(run.id)}>
                    <time dateTime={run.startedAt}>{new Date(run.startedAt).toLocaleString()}</time>
                    <span className='truncate'>{run.status}</span><ExternalLink size={14}/>
                </a>)}
        </div>}
    </div>
}
