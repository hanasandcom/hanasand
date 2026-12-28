import { Globe2, Plus } from 'lucide-react'
import type { BrowserPage } from '../workbench/liveBrowser'
import { ResearchProgress } from './browserViewport'

export function BrowserHeading({ page, label }: { page: BrowserPage, label: string }) {
    return <>
        {page.favicon ? <img src={page.favicon} width={19} height={19} alt='' /> : <Globe2 size={19} className='shrink-0' />}
        <span className='min-w-0 flex-1 text-left'>
            <span className='block truncate text-[13px] font-medium'>{page.title || label}</span>
            <span className='block truncate text-xs text-ui-muted'>{label}{page.live ? '' : ' · Closed'}</span>
        </span>
    </>
}

type Props = { pages: BrowserPage[], open: (item: BrowserPage) => void, add: () => void }
export function IdleTabs({ pages, open, add }: Props) {
    return <div className='my-3 flex flex-wrap items-center gap-2'>
        <div role='group' aria-label='Browser tabs' className='flex -space-x-2'>
            {pages.map(item => <button key={item.browserId} type='button' title={item.title || item.host}
                aria-label={'Open tab ' + item.host} onClick={() => { open(item) }}
                className='relative grid size-9 place-items-center rounded-full border border-ui-border bg-ui-panel shadow-md hover:z-10 hover:border-ui-muted focus-visible:z-10'>
                {item.favicon ? <img className='size-4 rounded-sm' src={item.favicon} alt='' /> : <Globe2 size={16} />}
            </button>)}
        </div>
        <button type='button' aria-label='New tab' disabled={pages.length >= 5}
            title={pages.length >= 5 ? 'Five tabs open' : 'New tab'} onClick={() => add()}
            className='grid size-8 place-items-center rounded-full text-ui-muted hover:bg-ui-text/10 disabled:opacity-40'><Plus size={16} /></button>
        <ResearchProgress pages={pages} pending={false} />
    </div>
}
