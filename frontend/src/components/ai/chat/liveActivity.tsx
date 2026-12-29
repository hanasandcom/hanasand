import { Activity, ArrowUpRight, X } from 'lucide-react'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { BrowserApproval, BrowserControl } from './browserControls'
import { toolSummary } from './toolSummary'
import type { LiveBrowser } from '../workbench/liveBrowser'

type Props = { browser: LiveBrowser, conversation: AIConversation, thinking: boolean }

export default function LiveActivity({ browser, conversation, thinking }: Props) {
    const ref = useRef<HTMLDialogElement>(null)
    const [open,setOpen] = useState(false)
    const pages = browser.pages.filter(page=>page.live && page.conversationId===conversation.id)
    const review = pages.some(page=>page.approval)
    const tools = open ? conversation.messages.filter(m=>m.role==='tool').slice(-20).reverse().map(toolSummary) : []
    const label = review ? 'AI activity · Approval needed' : 'AI activity'
    return <>
        <button type='button' aria-label={label} title={label} onClick={()=>{setOpen(true);ref.current?.showModal()}}
            className='relative grid size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'>
            <Activity size={16}/>
            {(review || thinking) && <span
                className={'absolute top-1 right-1 size-1.5 rounded-full '+(review?'bg-ui-danger':'bg-ui-text')}/>}
        </button>
        <dialog ref={ref} aria-label='AI activity' onClose={()=>setOpen(false)}
            className={'m-auto max-h-[80dvh] w-[min(92vw,34rem)] rounded-2xl border'
                + ' border-ui-border bg-ui-canvas px-5 pb-5 text-sm text-ui-text backdrop:bg-black/60'}>
            <header className='sticky top-0 flex items-center justify-between bg-ui-canvas py-3'>
                <h2 className='font-semibold'>AI activity {thinking && '· Working'}</h2>
                <button type='button' aria-label='Close activity' className='p-2' onClick={()=>ref.current?.close()}><X size={16}/></button>
            </header>
            {open && pages.map(page=><section key={page.browserId} className='border-t border-ui-border py-3'>
                <div className='flex items-center justify-between gap-2'>
                    <span className='truncate'>{page.host}</span>
                    <BrowserControl page={page} send={browser.send}/>
                </div>
                <p className='text-xs text-ui-muted'>{page.paused?'Paused':page.activity}</p>
                <BrowserApproval page={page} send={browser.send}/>
            </section>)}
            {!pages.length && !tools.length && <p className='text-ui-muted'>No tool calls in this chat yet.</p>}
            {tools.map(t=><details key={t.id} className='border-t border-ui-border py-3'>
                <summary className='flex cursor-pointer justify-between gap-2'>
                    <span className='truncate'>{t.name}</span><span className='text-xs text-ui-muted'>{t.status}</span>
                </summary>
                <pre className='mt-2 max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere text-xs'>
                    {t.detail || 'No output recorded'}</pre>
            </details>)}
            <Link href='/agent-activity' target='_blank' rel='noopener' className='mt-4 inline-flex items-center gap-2'>
                All conversations <ArrowUpRight size={15}/>
            </Link>
        </dialog>
    </>
}
