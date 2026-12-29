'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Minus, PanelRightOpen, X } from 'lucide-react'
import AICommandShortcut from '@/components/header/aiCommandShortcut'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { SidebarContext } from './contextReview'
import { readSelection, redact } from './pageContext'
import styles from './sidebar.module.css'

export default function AssistantSidebar() {
    const {organizationId,switching,serviceAccount} = useWorkspace()
    const path = usePathname() || '/'
    if (switching || serviceAccount) return null
    if (/^\/(ai|auth|login|signup|switch-account|passwords?|pwned|reset-password|sandbox\/embed)(\/|$)/.test(path)) return null
    return <Panel key={organizationId}/>
}

function Panel() {
    const [mode,setMode] = useState<'closed'|'hidden'|'open'>('closed')
    const path = usePathname()
    const [incident,setIncident] = useState({path,text:''})
    const detail = incident.path===path ? incident.text : ''
    const setDetail = (text: string)=>setIncident({path,text})
    const close = useRef<HTMLButtonElement>(null)
    const trigger = useRef<HTMLButtonElement>(null)
    const open = mode==='open'
    function show(text: string) {
        setDetail(text)
        setMode('open')
    }
    function minimize() {
        setMode('hidden')
        setDetail('')
        requestAnimationFrame(()=>trigger.current?.focus())
    }
    useEffect(()=>{
        function inspect(event: Event) {
            const value = (event as CustomEvent).detail
            if (typeof value==='string') show(redact(value))
        }
        window.addEventListener('hanasand:investigate',inspect)
        return ()=>window.removeEventListener('hanasand:investigate',inspect)
    },[path])
    useEffect(()=>{if(open) close.current?.focus()},[open])
    return <>
        {!open && <button ref={trigger} type='button' title='Ask Hanasand AI' aria-label='Open AI sidebar'
            onMouseDown={e=>e.preventDefault()} onClick={()=>show(readSelection())}
            className={'fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex h-11 items-center gap-2 rounded-full'
                + ' border border-ui-border bg-ui-panel px-3 text-sm text-ui-text shadow-lg hover:bg-ui-raised'}>
            <PanelRightOpen size={17}/><span>AI</span>
        </button>}
        {mode!=='closed' && <aside aria-label='Hanasand AI sidebar' hidden={!open}
            onKeyDown={e=>{if(e.key==='Escape' && !e.defaultPrevented && !(e.target as Element).closest('dialog')) minimize()}}
            className={styles.panel+' fixed right-0 bottom-0 z-[250] border-l border-ui-border bg-ui-canvas text-ui-text shadow-xl'}>
            <div className='flex h-full flex-col pb-[env(safe-area-inset-bottom)]'>
                <div className='flex shrink-0 items-center gap-1 border-b border-ui-border px-4 py-1'>
                    <span className='flex-1 text-sm font-semibold'>Hanasand AI</span>
                    <button type='button' ref={close} aria-label='Minimize AI sidebar' title='Minimize'
                        className='p-2' onClick={minimize}><Minus size={17}/></button>
                    <button type='button' aria-label='Close AI sidebar' title='Close'
                        className='p-2' onClick={()=>{setMode('closed');setDetail('')}}><X size={17}/></button>
                </div>
                <div className='min-h-0 flex-1'>
                    <SidebarContext.Provider value={{detail,reset:()=>setDetail('')}}>
                        <AICommandShortcut query='' submit={false} fullscreen={false} isAuthenticated onSubmitted={()=>{}}/>
                    </SidebarContext.Provider>
                </div>
            </div>
        </aside>}
    </>
}
