import { Download, MousePointer2, Pause, Play } from 'lucide-react'
import type { BrowserPage, LiveBrowser } from '../workbench/liveBrowser'

type Props = { page: BrowserPage, send: LiveBrowser['send'] }

export function BrowserControl({ page, send }: Props) {
    const { paused, activity } = page
    const label = paused ? 'Resume AI control' : 'Pause AI control'
    return <button type='button' title={label} aria-label={label} onClick={() => send(page, { type: paused ? 'resume' : 'pause' })}
        className='grid size-8 shrink-0 place-items-center rounded-full text-ui-muted hover:bg-ui-text/10 hover:text-ui-text'>
        {paused ? <Play size={15} /> : activity ? <Pause size={15} /> : <MousePointer2 size={15} />}
    </button>
}

export function BrowserApproval({ page, send }: Props) {
    const request = page.approval
    if (!page.live || !request) return null
    const { id, host, action, label, text } = request
    return <div role='group' aria-label='Browser approval'
        className='my-2 max-w-lg rounded-xl border border-ui-border bg-ui-panel p-3 text-sm'>
        <div role='alert' className='wrap-anywhere'>
            <span className='block text-xs text-ui-muted'>{host}</span>
            {action === 'click' ? 'Click' : 'Type into'} <bdi className='font-medium'>{label}</bdi>?
            {action === 'type' && <pre className='my-2 max-h-36 overflow-auto whitespace-pre-wrap rounded-lg bg-ui-canvas p-2 text-xs'>{text}</pre>}
        </div>
        <div className='mt-2 flex justify-end gap-2 text-xs'>
            <button type='button' className='rounded-full px-3 py-2 hover:bg-ui-text/10'
                onClick={() => send(page, { type: 'decline', id })}>Decline</button>
            <button type='button' className='rounded-full bg-ui-text px-3 py-2 font-medium text-ui-canvas'
                onClick={() => send(page, { type: 'approve', id })}>Allow once</button>
        </div>
    </div>
}

export function BrowserDownloads({ pages }: { pages: BrowserPage[] }) {
    return <>{pages.flatMap(page => page.downloads?.map((file, index) =>
        <a key={page.browserId + ':' + index} download={file.name} href={'data:application/octet-stream;base64,' + file.data}
            className='mr-2 inline-flex max-w-full items-center gap-2 rounded-full bg-ui-text/5 px-3 py-2 text-xs hover:bg-ui-text/10'>
            <Download aria-hidden size={14} /><span className='truncate'>{file.name}</span>
        </a>) ?? [])}</>
}
