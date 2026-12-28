import { Copy, Ellipsis, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'

export function reorder(keys: string[], source: string, target: string) {
    if (source === target || !keys.includes(source) || !keys.includes(target)) return keys
    const next = keys.filter(key => key !== source)
    next.splice(keys.indexOf(target), 0, source)
    return next
}

type Props = { close: () => void, duplicate?: () => void, reopen?: () => void }
export function TabActions({ close, duplicate, reopen }: Props) {
    const [open, setOpen] = useState(false)
    return <div className='relative' onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => {
        if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false) }
    }}>
        <button type='button' aria-expanded={open} aria-label='Tab actions' title='Tab actions'
            onClick={() => setOpen(!open)} className='grid size-8 place-items-center rounded-full hover:bg-ui-text/10'>
            <Ellipsis size={17} />
        </button>
        {open && <div className='absolute right-0 z-20 w-max rounded-xl border border-ui-border bg-ui-panel p-1 text-xs shadow-lg'>
            {([[duplicate, 'Duplicate tab', Copy], [reopen, 'Reopen closed tab', RotateCcw], [close, 'Close tab', X]] as const).map(([run, label, Icon]) =>
                run && <button type='button' key={label} onClick={() => { setOpen(false); run() }}
                    className='flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-ui-text/10'>
                    <Icon size={14} />{label}
                </button>)}
            <span className='block px-3 py-1 text-ui-muted'>Alt + T / W / Shift + T</span>
        </div>}
    </div>
}
