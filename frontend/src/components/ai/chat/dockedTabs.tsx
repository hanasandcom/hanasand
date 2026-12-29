import {Globe2} from 'lucide-react'
import {reorder} from './browserTabActions'
import type {BrowserPage, LiveBrowser} from '../workbench/liveBrowser'
import {useRef} from 'react'
export const tabKey = (page: BrowserPage) => JSON.stringify([page.toolId, page.browserId])
export function DockedTabs({pages,page,send,storage,select,setOrder,setNotice}: {
    pages: BrowserPage[],page: BrowserPage,send: LiveBrowser['send'],storage: string,select: (id: string) => void,
    setOrder: (order: string[]) => void,setNotice: (notice: string) => void
}){
    const drag=useRef('')
    return <div role='group' aria-label='Browser tabs' className='flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
        {pages.map(item => <button key={tabKey(item)} type='button' aria-pressed={item === page}
            draggable onDragStart={event => {
                drag.current = tabKey(item)
                event.dataTransfer.setData('text/plain', item.host)
            }} onDragEnd={() => { drag.current = '' }} onDragOver={event => event.preventDefault()}
            onDrop={event => {
                event.preventDefault()
                const next = reorder(pages.map(tabKey), drag.current, tabKey(item))
                setOrder(next)
                try { localStorage.setItem(storage + ':order', JSON.stringify(next)) } catch { /* Private browsing. */ }
            }}
            title={item.title || item.host} onClick={() => { send(item, { type: 'select' }); select(tabKey(item)); setNotice('') }}
            className={'flex min-w-24 max-w-48 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs '
                + (item === page ? 'bg-ui-text/10 text-ui-text' : 'text-ui-muted hover:bg-ui-text/5')}>
            {item.favicon ? <img src={item.favicon} width={15} height={15} alt='' /> : <Globe2 size={15} />}
            <span className='truncate'>{item.host.replace(/^www\./, '')}{item.live ? '' : ' · Closed'}</span>
        </button>)}
    </div>
}
