import {Maximize,Minimize} from 'lucide-react'
import {useEffect,useRef,type ReactNode,type KeyboardEventHandler} from 'react'
import type {BrowserPage, LiveBrowser} from '../workbench/liveBrowser'
import type {useDock} from '../browserDock'
import {BrowserApproval} from './browserControls'

export function DockedPage({layout,tabs,menu,toolbar,page,send,children,notice,onKeyDown}: {
    layout: NonNullable<ReturnType<typeof useDock>>, tabs: ReactNode, menu: ReactNode, toolbar: ReactNode,
    page: BrowserPage,send: LiveBrowser['send'],children: ReactNode, notice: string,onKeyDown: KeyboardEventHandler<HTMLDivElement>
}){
    const box=useRef<HTMLDivElement>(null)
    const {full,toggle}=layout
    const id=page.browserId
    const latest=useRef({page,send})
    useEffect(()=>{ latest.current={page,send} },[page,send])
    useEffect(()=>{
        const el=box.current
        if(!el || !page.manual) return
        let timer: number
        const observer=new ResizeObserver(([entry])=>{
            clearTimeout(timer)
            const {width,height}=entry.contentRect
            if(width && height) timer=window.setTimeout(()=>{
                const current=latest.current
                current.send(current.page,{type:'resize',width:Math.round(width),height:Math.round(height)})
            },120)
        })
        observer.observe(el)
        return ()=>{observer.disconnect();clearTimeout(timer)}
    },[id,page.manual])
    const label=full?'Exit full view':'Fullscreen'
    return <div className='flex min-h-0 flex-1 flex-col' onKeyDown={onKeyDown}>
        <div className='flex items-center gap-1 border-b border-ui-border px-2 py-1'>
            {tabs}{menu}
            <button type='button' aria-label={label} title={label} onClick={toggle}
                className='flex h-8 shrink-0 items-center gap-2 rounded-full px-2 text-xs text-ui-muted hover:bg-ui-text/10'>
                {full?<><Minimize size={14}/>Exit full view</>:<Maximize size={15}/>}
            </button>
        </div>
        <div className='border-b border-ui-border px-2 pt-2 [&_input]:text-center'>{toolbar}</div>
        <BrowserApproval key={page.approval?.id} page={page} send={send}/>
        <div ref={box} className='min-h-0 flex-1 overflow-auto bg-ui-canvas'>{children}</div>
        {notice && <p role='alert'>{notice}</p>}
    </div>
}
