import { ArrowUpRight, X } from 'lucide-react'
import { useRef, useState } from 'react'
import AICommandShortcut from '@/components/header/aiCommandShortcut'

export default function Investigate({ service }: {service?: string}) {
    const [open, setOpen] = useState(false)
    const modal = useRef<HTMLDialogElement>(null)
    const prompt = 'Why is ' + (service || 'my site') + ' slow? Confirm the service and time window with me if unclear. '
        + 'Compare request latency and errors with host CPU and memory. Trace the slowest route in its workspace. '
        + 'Show evidence and a proposed patch with a regression test. Stop for my approval before editing or deploying. '
        + 'After an approved release, repeat the browser check and compare timings.'
    return <>
        <button type='button' className='inline-flex items-center gap-1 rounded-lg bg-ui-raised px-3 py-2 text-sm hover:bg-ui-text/10'
            onClick={()=>{ setOpen(true); modal.current?.showModal() }}>
            Investigate latency <ArrowUpRight size={15}/>
        </button>
        <dialog ref={modal} aria-label='Investigate latency' onClose={()=>setOpen(false)}
            className={'m-auto h-[85dvh] w-[min(96vw,72rem)] rounded-2xl border'
                + ' border-ui-border bg-ui-canvas text-ui-text backdrop:bg-black/60'}>
            <div className='flex h-full flex-col'>
                <div className='flex items-center justify-between border-b border-ui-border px-4 py-2 text-sm'>
                    Review your request
                    <button type='button' aria-label='Close investigation' className='p-2'
                        onClick={()=>modal.current?.close()}><X size={16}/></button>
                </div>
                <div className='min-h-0 flex-1'>
                    {open && <AICommandShortcut query={prompt} submit={false} fullscreen isAuthenticated onSubmitted={()=>{}}/>}
                </div>
            </div>
        </dialog>
    </>
}
