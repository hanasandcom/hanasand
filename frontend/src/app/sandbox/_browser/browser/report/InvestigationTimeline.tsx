import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, History, RefreshCw, Sparkles } from 'lucide-react'
import type { BrowserReport } from './reportTypes'
import { historyScores, readHistoryEntry, type HistoryEntry } from './investigationHistory'

type Props = {report: BrowserReport; endpoint: string; onSelect: (id: string) => void}
const pageSize = 4

export function InvestigationTimeline({report, endpoint, onSelect}: Props) {
    const runs = report.runs || []
    const [open, setOpen] = useState(false)
    const [offset, setOffset] = useState(() => Math.floor(Math.max(0, runs.findIndex(run => run.id === report.runId))/pageSize)*pageSize)
    const [entries, setEntries] = useState<Record<string,HistoryEntry|null>>({})
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (!open) return
        const controller = new AbortController()
        const load = async () => {
            // Keep one page plus the immediately preceding run for deltas.
            for (const run of report.runs?.slice(offset, offset+pageSize+1) || []) {
                if (controller.signal.aborted) break
                const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
                const item = await readHistoryEntry(endpoint, run.id, report, signal).catch(() => null)
                if (!controller.signal.aborted) setEntries(old => ({...old,[run.id]:item}))
            }
        }
        void load()
        return () => controller.abort()
    }, [open, offset, endpoint, report, attempt])
    if (runs.length < 2) return null
    const page = runs.slice(offset, offset+pageSize)
    function move(next: number) {
        setEntries({})
        setOffset(next)
    }
    const button = 'rounded-lg p-2 text-ui-muted hover:bg-ui-raised hover:text-ui-text'
    return <details className='group/history clear-both mb-4 min-w-0 text-sm' onToggle={e => {
        setOpen(e.currentTarget.open)
        if (!e.currentTarget.open) setEntries({})
    }}>
        <summary className='flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden'>
            <History size={16}/>Investigation timeline<span className='ml-auto text-xs tabular-nums text-ui-muted'>{runs.length}</span>
            <ChevronDown size={16} className='group-open/history:rotate-180'/>
        </summary>
        {open && <ol className='mt-3 border-l border-ui-border pl-2'>
            {page.map((run, index) => {
                const item = entries[run.id]
                const previous = runs[offset+index+1]
                const scores = item && historyScores(item, previous ? entries[previous.id] || undefined : undefined)
                const active = run.id === report.runId
                return <li key={run.id} className='flex min-w-0 items-center'>
                    <button type='button' onClick={() => onSelect(run.id)} aria-current={active?'step':undefined} disabled={active||item===null}
                        className='flex min-w-0 flex-1 items-center gap-2 rounded-lg p-2 text-left text-xs text-ui-muted enabled:hover:bg-ui-raised aria-[current=step]:bg-ui-panel'>
                        {item?.preview && <img src={item.preview} alt='' className='aspect-video w-14 shrink-0 rounded object-cover object-top sm:w-20'/>}
                        <span className='grid min-w-0 flex-1 gap-1'>
                            <span className='flex flex-wrap items-center gap-1.5'>
                                <time dateTime={run.startedAt} className='font-medium text-ui-text'>{new Date(run.startedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>
                                {item?.warning && <AlertTriangle aria-label='Flagged evidence' size={14} className='text-ui-warning'/>}
                                {run.status !== 'ended' && run.status}
                            </span>
                            {item?.destination && <span className='break-all'>{previous && entries[previous.id]?.destination && entries[previous.id]?.destination!==item.destination ? entries[previous.id]?.destination+' → ' : ''}{item.destination}</span>}
                            {scores && <span className='tabular-nums'>{scores}</span>}
                            {item?.assessment && <span className='line-clamp-2 [overflow-wrap:anywhere]'>{item.assessment}</span>}
                            {item?.finding && <span className='flex items-center gap-1'><Sparkles size={13} aria-label='AI evidence' className='shrink-0'/>{item.notes}<span className='truncate'>{item.finding}</span></span>}
                            {item === null && 'Details unavailable'}
                            {item === undefined && <span className='h-2 w-1/2 rounded bg-ui-border motion-safe:animate-pulse'/>}
                        </span>
                        {!active && item!==null && <ChevronRight className='shrink-0' size={14}/>}
                    </button>
                    {item===null && <button type='button' className={button} aria-label='Retry history' onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={14}/></button>}
                </li>
            })}
        </ol>}
        {open && runs.length>pageSize && <div className='flex items-center justify-end gap-1 text-xs text-ui-muted'>
            <span>{offset+1}–{offset+page.length} / {runs.length}</span>
            {offset>0 && <button type='button' className={button} aria-label='Newer runs' onClick={()=>move(offset-pageSize)}><ArrowUp size={15}/></button>}
            {offset+pageSize<runs.length && <button type='button' className={button} aria-label='Older runs' onClick={()=>move(offset+pageSize)}><ArrowDown size={15}/></button>}
        </div>}
    </details>
}
