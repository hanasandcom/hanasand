'use client'
import {createContext,useContext,useEffect,useRef,useState,type ReactNode,type Dispatch,type SetStateAction} from 'react'
import {MessageSquare, Minus} from 'lucide-react'
import styles from './browserDock.module.css'

type Dock = {
    full: boolean, open: boolean, collapsed: boolean, autoTab: string,
    toggle: () => void, collapse: () => void, setBrowsing: Dispatch<SetStateAction<boolean>>
}
const Context=createContext<Dock|null>(null)
export const useDock=()=>useContext(Context)

export function BrowserDock({children, enabled, open, setOpen, tab}: {
    children: ReactNode, enabled: boolean, open: boolean, setOpen: Dispatch<SetStateAction<boolean>>, tab?: string
}) {
    const grid=useRef<HTMLDivElement>(null)
    const [width,setWidth]=useState(410)
    const [wide,setWide]=useState(false)
    const [collapsed,setCollapsed]=useState(false)
    const [browsing,setBrowsing]=useState(false)
    const [autoTab,setAutoTab]=useState('')
    useEffect(()=>{
        if (enabled && tab && matchMedia('(min-width:1024px)').matches) {
            setAutoTab(tab)
            setOpen(true)
        }
    },[enabled,tab,setOpen])
    const active=enabled && open && browsing
    const full=active && wide
    useEffect(()=>{ if(!active) setWide(false) },[active])
    const resize=(x: number)=>{
        const rect=grid.current?.getBoundingClientRect()
        if(!rect) return
        const value=rect.right-x
        const available=rect.width-(grid.current?.firstElementChild?.clientWidth||0)
        setWide(value>=available-285)
        if(value<available-285) setWidth(Math.max(320,Math.round(value)))
    }
    const toggle=()=>{setWide(!wide);setCollapsed(false)}
    return <Context.Provider value={{full,open:active,collapsed,autoTab,toggle,collapse:()=>setCollapsed(!collapsed),setBrowsing}}>
        <div ref={grid} className={styles.grid} data-rail={enabled} data-open={open} data-full={full}
            style={{'--pane':browsing?width+'px':'22rem'} as React.CSSProperties}>
            {children}
            {active && <div className={styles.handle} role='separator' aria-label='Resize browser' aria-orientation='vertical'
                tabIndex={0} aria-valuenow={full?100:Math.min(99,Math.round(width/(grid.current?.clientWidth||1024)*100))}
                onDoubleClick={toggle}
                onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)) resize(e.clientX)}}
                onKeyDown={e=>{
                    if(e.key==='Enter') toggle()
                    else if(e.key==='Home') setWide(true)
                    else if(e.key==='End'){setWide(false);setWidth(320)}
                    else if(e.key==='ArrowLeft'||e.key==='ArrowRight') resize(e.currentTarget.getBoundingClientRect().left+(e.key==='ArrowLeft'?-48:48))
                    else return
                    e.preventDefault()
                }}/>}
        </div>
    </Context.Provider>
}

export function FloatingChat({children,title}: {children: ReactNode,title?: string}){
    const dock=useDock()
    return <div className={styles.chat} data-small={dock?.collapsed && dock.full}>
        {dock?.full && <button type='button' className={styles.title} onClick={dock.collapse}
            aria-label={dock.collapsed?'Show conversation':'Minimize conversation'} aria-expanded={!dock.collapsed}>
            <MessageSquare size={15}/><span className='flex-1 truncate text-left'>{title||'Chat'}</span>
            {!dock.collapsed && <Minus size={15}/>}
        </button>}
        {children}
    </div>
}
