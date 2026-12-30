'use client'
import {lazy,Suspense,useEffect,useRef,useState} from 'react'
import {Radar,X} from 'lucide-react'
import {usePathname} from 'next/navigation'
import {indicator} from './investigation'

const Preview=lazy(()=>import('./IndicatorPreview').then(module=>({default:module.IndicatorPreview})))

export default function IndicatorSelection({token}: {token: boolean}){
    const path=usePathname()
    const root=useRef<HTMLDivElement>(null)
    const [item,setItem]=useState<{value: string;x: number;y: number;open: boolean}>()
    useEffect(()=>{
        const clear=()=>setItem(undefined)
        clear()
        function outside(event: Event){
            if(!root.current?.contains(event.target as Node))clear()
        }
        function select(event: Event){
            if(!(event.target instanceof Element)||event.target.closest('input,textarea,select,[contenteditable],dialog,[role=dialog],button')||root.current?.contains(event.target))return
            const selection=window.getSelection()
            if(!selection?.rangeCount||selection.isCollapsed)return
            const range=selection.getRangeAt(0)
            if(range.startContainer!==range.endContainer || range.endOffset-range.startOffset>4096)return
            const value=indicator(selection.toString())
            if(!value)return
            const rect=range.getBoundingClientRect()
            setItem({value,x:Math.max(8,Math.min(innerWidth-48,rect.right+4)),y:Math.max(8,Math.min(innerHeight-48,rect.top>52?rect.top-44:rect.bottom+4)),open:false})
        }
        const key=(e: KeyboardEvent)=>{if(e.key==='Escape')clear();else if(e.key==='Shift')select(e)}
        document.addEventListener('pointerdown',outside,true)
        document.addEventListener('pointerup',select)
        document.addEventListener('keyup',key)
        document.addEventListener('scroll',outside,true)
        window.addEventListener('resize',clear)
        return ()=>{
            document.removeEventListener('pointerdown',outside,true)
            document.removeEventListener('pointerup',select)
            document.removeEventListener('keyup',key)
            document.removeEventListener('scroll',outside,true)
            window.removeEventListener('resize',clear)
        }
    },[path])
    if(!item)return null
    const close=()=>setItem(undefined)
    const title=item.open?'Close':'Investigate '+item.value
    return <div ref={root} className='fixed z-[100] max-h-[80dvh] max-w-[calc(100vw-1rem)] overflow-auto rounded-xl border border-ui-border bg-ui-panel text-ui-text shadow-xl'
        style={{left:item.open?'clamp(8px, '+item.x+'px, 100vw - 372px)':item.x,top:item.open?'min('+item.y+'px, 20dvh)':item.y,width:item.open?364:undefined}}>
        <button type='button' title={title} aria-label={title} className={'grid size-9 place-items-center rounded-lg hover:bg-ui-raised '+(item.open?'absolute right-0 top-0':'')}
            onClick={()=>item.open?close():setItem({...item,open:true})}>{item.open?<X size={15}/>:<Radar size={17}/>}</button>
        {item.open && <Suspense fallback={null}><Preview workspace={token} value={item.value} close={close}/></Suspense>}
    </div>
}
