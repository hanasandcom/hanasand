import {useRef,useState,useEffect} from 'react'
import {Maximize2,X} from 'lucide-react'
import type {BrowserReport} from './reportTypes'
import {screenshot} from './reportAssessment'
import {highlightChanges,pageImage} from './visualDelta'

const modes=['Side by side','Slider','Changes'] as const

function Pictures({before,after}: {before: string;after: string}){
    const [mode,setMode]=useState<typeof modes[number]>(modes[0])
    const [split,setSplit]=useState(50)
    const [note,setNote]=useState('')
    const canvas=useRef<HTMLCanvasElement>(null)
    const left=useRef<HTMLImageElement>(null)
    const right=useRef<HTMLImageElement>(null)
    useEffect(()=>{
        const a=left.current,b=right.current,layer=canvas.current
        if(!a||!b||!layer||mode!=='Changes')return
        let cancelled=false
        Promise.all([a.decode(),b.decode()]).then(()=>{
            if(cancelled)return
            if(Math.abs(a.naturalWidth/a.naturalHeight-b.naturalWidth/b.naturalHeight)>0.01){
                setNote('Different screen proportions. Use side by side to compare.')
                return
            }
            const scale=Math.min(1,1440/b.naturalWidth,1200/b.naturalHeight)
            const w=layer.width=Math.max(1,Math.round(b.naturalWidth*scale))
            const h=layer.height=Math.max(1,Math.round(b.naturalHeight*scale))
            const ctx=layer.getContext('2d',{willReadFrequently:true})
            if(!ctx)throw Error()
            const pixels=(image: HTMLImageElement)=>{
                ctx.drawImage(image,0,0,w,h)
                return ctx.getImageData(0,0,w,h).data
            }
            const {overlay,percent}=highlightChanges(pixels(a),pixels(b))
            ctx.putImageData(new ImageData(overlay,w,h),0,0)
            setNote(percent ? (percent<0.1?'<0.1':percent.toFixed(1))+'% of sampled pixels changed · highlighted in orange' : 'No visible changes above the comparison threshold.')
        }).catch(()=>{if(!cancelled)setNote('Could not compare these images.')})
        return ()=>{cancelled=true}
    },[before,after,mode])
    const side=mode==='Side by side'
    return <div className='min-w-0'>
        <div className='mb-3 flex flex-wrap gap-1 text-xs'>
            {modes.map(m=><button type='button' key={m} aria-pressed={m===mode} onClick={()=>{if(m!==mode){setNote('');setMode(m)}}}
                className='rounded-lg px-2 py-1.5 text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>{m}</button>)}
        </div>
        <div className='mb-1 flex justify-between text-xs text-ui-muted'><span>{mode==='Changes'?'Difference':'Earlier'}</span><span>Current</span></div>
        <div className={side?'grid grid-cols-2 items-start gap-2':'relative isolate overflow-hidden rounded-lg'}>
            <img ref={left} src={before} alt='Earlier page' draggable={false}
                className={side?'w-full rounded-lg':'absolute inset-0 z-10 h-full w-full object-contain'}
                style={side?undefined:{clipPath:'inset(0 '+(mode==='Slider'?100-split:100)+'% 0 0)'}}/>
            <img ref={right} src={after} alt='Current page' draggable={false} className='w-full rounded-lg'/>
            {mode==='Changes' && <canvas ref={canvas} className='absolute inset-0 h-full w-full' aria-hidden/>}
            {mode==='Slider' && <>
                <span style={{left:split+'%'}} className='absolute inset-y-0 z-20 w-0.5 bg-white shadow' />
                <input aria-label='Reveal earlier screenshot' type='range' min='0' max='100' value={split}
                    onChange={e=>setSplit(Number(e.target.value))} className='absolute inset-0 z-30 h-full w-full cursor-ew-resize opacity-0'/>
            </>}
        </div>
        {mode==='Slider' && <input aria-label='Comparison position' type='range' min='0' max='100' value={split} onChange={e=>setSplit(Number(e.target.value))} className='mt-2 w-full accent-current'/>}
        {mode==='Changes' && <p role='status' className='mt-2 text-xs text-ui-muted'>{note||'Comparing images…'}</p>}
    </div>
}

export function ScreenshotComparison({older,current}: {older: BrowserReport;current: BrowserReport}){
    const dialog=useRef<HTMLDialogElement>(null)
    const [expanded,setExpanded]=useState(false)
    const before=screenshot(pageImage(older)),after=screenshot(pageImage(current))
    if(!before||!after)return <p className='py-2 text-xs text-ui-muted'>Both runs need a saved page screenshot for visual comparison.</p>
    return <div className='relative my-3'>
        <button type='button' aria-label='Expand comparison' className='absolute right-0 top-0 rounded-md p-1.5 text-ui-muted hover:bg-ui-raised' onClick={()=>{setExpanded(true);dialog.current?.showModal()}}><Maximize2 size={15}/></button>
        <div className='[&>div>div:first-child]:pr-8'><Pictures before={before} after={after}/></div>
        <dialog aria-label='Screenshot comparison' className='m-auto max-h-[94dvh] w-[96vw] max-w-screen-2xl rounded-xl bg-ui-panel p-4 text-ui-text backdrop:bg-black/75' ref={dialog} onClose={()=>setExpanded(false)}>
            <button type='button' aria-label='Close comparison' className='float-right rounded-md p-1.5 hover:bg-ui-raised' onClick={()=>dialog.current?.close()}><X size={16}/></button>
            {expanded && <Pictures before={before} after={after}/>}
        </dialog>
    </div>
}
