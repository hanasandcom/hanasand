import type { Capture } from '../types'

export function LiveEvidence({captures,logs,findings}: {captures: Capture[];logs: string[];findings: string[]}) {
    const pages=captures.filter(c=>c.kind==='page')
    const images=pages.filter(c=>c.image).slice(0,3)
    const requests=pages.find(c=>c.networkSummary?.recentRequests?.length)?.networkSummary?.recentRequests||[]
    return <details open className='rounded-xl bg-ui-panel px-4 py-3 text-xs'>
        <summary className='flex cursor-pointer items-center gap-2 text-sm'><span className='size-2 rounded-full bg-ui-primary'/>Live evidence
            <span className='ml-auto text-xs text-ui-muted'>{requests.length} recent requests · {logs.length} logs</span>
        </summary>
        <div className='mt-2 grid gap-2 [overflow-wrap:anywhere]'>
            {findings.slice(0,2).map((f,i)=><p key={i}>{f}</p>)}
            <div className='flex gap-2 empty:hidden'>{images.map(c=><img key={c.id} src={c.image||undefined} alt={c.label} className='max-h-20 w-1/4 rounded object-contain'/>)}</div>
            {requests.slice(-3).reverse().map((r,i)=><div key={i} className='flex gap-3'><span className='tabular-nums'>{r.status||r.failure||r.method}</span><span className='truncate text-ui-muted'>{r.url?.split('?')[0]}</span></div>)}
            {logs.slice(-2).map((l,i)=><p className='line-clamp-2 text-ui-muted' key={i}>{l}</p>)}
        </div>
    </details>
}
