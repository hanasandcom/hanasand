import { Check, ChevronRight, LoaderCircle, X } from 'lucide-react'

const workers = [
    { name: '◆ Ingrid', task: 'Read build logs', action: 'journalctl -u builder', result: 'Build #482 started on worker-02 at 09:14.' },
    { name: '● Lars', task: 'Check CPU', action: 'list_hosts()', result: 'CPU on oslo-02 rose from 18% to 68% at 09:14.' },
]

export default function HomepageAgents({ count, done, selected, onSelect, playing }: {
    count: number; done: number; selected: number | null; onSelect: (index: number | null) => void; playing: boolean
}) {
    const active = selected === null ? null : workers[selected]
    return (
        <>
            <div className='mt-4 grid grid-cols-2 gap-2'>
                {workers.slice(0, count).map(({ name, task }, index) => (
                    <button type='button' key={name} aria-expanded={selected === index}
                        onClick={() => onSelect(selected === index ? null : index)}
                        className='rounded-xl border border-white/15 bg-white/5 p-3 text-left hover:bg-white/10 aria-expanded:border-emerald-300'>
                        <span className='flex items-center justify-between'>
                            <span className={index === 0 ? 'text-sky-300' : 'text-amber-200'}>{name}</span>
                            <ChevronRight size={14} aria-hidden />
                        </span>
                        <span className='block py-1 font-sans text-sm'>{task}</span>
                        <span className='flex items-center gap-1 text-xs text-zinc-300'>
                            {index < done ? <><Check size={12} aria-hidden /> Done</>
                                : <><LoaderCircle size={12} aria-hidden className={playing ? 'motion-safe:animate-spin' : ''} /> Working…</>}
                        </span>
                    </button>
                ))}
            </div>
            {active && (
                <div className='mt-3 text-xs leading-5'>
                    <button aria-label='Close agent details' onClick={() => onSelect(null)} className='float-right rounded p-1 hover:bg-white/10'><X size={16} /></button>
                    <code className='text-emerald-300'>$ {active.action}</code>
                    <p>{active.result}</p>
                </div>
            )}
        </>
    )
}
