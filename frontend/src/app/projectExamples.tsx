import { useState } from 'react'
import { Check, Croissant, Minus, Plus, Server, Wheat } from 'lucide-react'

type Props = { view: number }

export function Workspace({ view }: Props) {
    const [quantity, setQuantity] = useState(2)
    if (view === 0) return (
        <div className='grid gap-4'>
            <p><strong className='text-ui-danger'>Hanasand AI</strong> · Add quantity controls and update the total.</p>
            <pre data-type className='whitespace-pre-wrap rounded-lg bg-ui-canvas p-3 font-mono text-[0.92em] leading-6'><span className='text-ui-muted line-through'>− const total = price</span>{'\n'}{'+ const [qty, setQty] = useState(2)\n+ const total = price * qty\n+ const add = () => setQty(qty + 1)\n+ const remove = () =>\n+   setQty(Math.max(0, qty - 1))'}</pre>
        </div>
    )
    if (view === 1) return (
        <div>
            <p className='mb-3 font-mono text-ui-muted'>$ bun test cart.test.tsx</p>
            <ul>{['Two croissants cost 84 kr', 'Adding one updates the total to 126 kr', 'Quantity never drops below zero'].map(test => (
                <li key={test} className='flex items-center gap-2 border-b border-ui-border/50 py-3'><Check size={15} />{test}</li>
            ))}</ul>
            <p className='mt-4 font-mono'>3 passed · 0 failed</p>
        </div>
    )
    return (
        <div className='rounded-xl bg-[#fff2d9] p-[5%] text-[#542311]'>
            <div className='flex items-center gap-2 border-b border-current/20 pb-3 font-serif text-xl font-semibold'><Wheat size={20} /> Fjord Bakery</div>
            <div className='flex flex-wrap items-center justify-between gap-2 py-5'>
                <div className='flex items-center gap-3'>
                    <Croissant size={34} strokeWidth={1.4} />
                    <div><strong>Butter croissant</strong><p>42 kr each</p></div>
                </div>
                <div className='flex items-center rounded-full border border-current/30'>
                    <button aria-label='Remove croissant' className='grid size-10 place-items-center disabled:opacity-30' disabled={!quantity} onClick={() => setQuantity(quantity - 1)}><Minus size={14} /></button>
                    <span className='w-5 text-center tabular-nums'>{quantity}</span>
                    <button aria-label='Add croissant' className='grid size-10 place-items-center disabled:opacity-30' disabled={quantity >= 99} onClick={() => setQuantity(quantity + 1)}><Plus size={14} /></button>
                </div>
            </div>
            <div className='flex justify-between border-t border-current/20 pt-3 font-semibold'>Pickup total <output>{42 * quantity} kr</output></div>
        </div>
    )
}

const hosts = [['oslo-01', 6], ['oslo-02', 12], ['bergen-01', 2]] as const

export function Compute({ view }: Props) {
    const [selected, pick] = useState(2)
    const [ram, reserve] = useState(4)
    return (
        <div>
            <p className='mb-3 flex items-center justify-between font-mono'>web-01 <span className='text-ui-muted'>{ram === 1 ? 'Container · 1 GB' : 'VM · 4 GB'}</span></p>
            <div className='mb-1 flex items-center gap-4'>
                {[4, 1].map(size => <button key={size} onClick={() => reserve(size)} aria-pressed={size === ram}
                    className='min-h-9 text-ui-muted aria-pressed:text-ui-text aria-pressed:underline underline-offset-4'>{size === 1 ? 'Container' : 'Virtual machine'}</button>)}
            </div>
            {hosts.map(([name, used], i) => (
                <button key={name} aria-pressed={selected === i} onClick={() => pick(i)}
                    className='flex min-h-12 w-full items-center gap-3 border-t border-ui-border/50 font-mono hover:bg-ui-raised'>
                    <Server size={16} aria-hidden />{name}
                    <span className='flex h-2 grow overflow-hidden rounded-full bg-ui-border'>
                        <span className='bg-ui-muted' style={{ width: used / 16 * 100 + '%' }} />
                        {i === selected && <span className='bg-ui-danger' style={{ width: ram / 16 * 100 + '%' }} />}
                    </span>
                    <span>{used + (i === selected ? ram : 0)}/16 GB</span>
                </button>
            ))}
            {view === 1 && <div className='h-1 bg-ui-raised'><div data-progress className='h-full bg-ui-danger' /></div>}
            <p className='mt-3 text-ui-muted'>{['Planned on', 'Starting on', 'Running on'][view]} {hosts[selected][0]} <span className='text-ui-danger'>+{ram} GB</span> · {16 - hosts[selected][1] - ram} GB free</p>
        </div>
    )
}

const series = [
    [32, 49, 44, 58, 43, 54, 48, 52, 63, 48, 55, 44, 48, 60, 55, 48, 43, 56, 49, 40, 44],
    [40, 62, 73, 66, 96, 115, 91, 103, 107, 138, 170, 122, 116, 109, 130, 104, 86, 93, 90, 66, 54],
    [53, 86, 110, 145, 130, 185, 210, 190, 250, 315, 294, 348, 270, 290, 303, 231, 201, 194, 130, 95, 66],
]

type ChartProps = Props & { progress: number, limit: number, setLimit: (n: number) => void }

export function LoadChart({ view, progress, limit, setLimit }: ChartProps) {
    const samples = series[view]
    const [hover, inspect] = useState<number>()
    const position = progress * (samples.length - 1)
    const index = Math.floor(position)
    const data = samples.slice(0, index + 1)
    const current = samples[index] + (position - index) * (samples[Math.ceil(position)] - samples[index])
    const x = position * 25
    const y = 120 - current / 3
    const over = data.filter(ms => ms > limit).length
    const points = data.map((ms, i) => i * 25 + ',' + (120 - ms / 3)).join(' ') + ' ' + x + ',' + y
    const marker = hover === undefined ? undefined : Math.min(index, hover)
    return (
        <div>
            <label className='mb-3 flex flex-wrap items-center gap-2'>
                Limit {limit} ms
                <input aria-label='Latency limit' type='range' min='50' max='350' step='10' value={limit}
                    onChange={e => setLimit(Number(e.target.value))} className='min-w-16 flex-1 accent-ui-danger' />
                <span>{over}/{data.length} over</span>
            </label>
            <div className='flex items-end justify-between text-ui-muted'>
                <div>Peak latency<strong className='block text-3xl font-medium tracking-tight text-ui-text'>{Math.max(...data)} ms</strong></div>
                <span>{marker === undefined ? 'Mean · ' + Math.round(data.reduce((a, b) => a + b) / data.length)
                    : marker * 3 + 's · ' + data[marker]} ms</span>
            </div>
            <svg onPointerLeave={() => inspect(undefined)} onPointerMove={event => {
                const rect = event.currentTarget.getBoundingClientRect()
                inspect(Math.max(0, Math.round(20 * (event.clientX - rect.left) / rect.width)))
            }} role='img' aria-label='Response time over one minute, scale 0 to 360 milliseconds'
            className='mt-4 h-28 w-full overflow-visible text-ui-danger' viewBox='0 0 500 120' preserveAspectRatio='none'>
                <defs><linearGradient id='latency-fill' x1='0' y1='0' x2='0' y2='1'><stop stopColor='currentColor' stopOpacity='.35' /><stop offset='1' stopColor='currentColor' stopOpacity='.02' /></linearGradient></defs>
                <path d='M0 0H500 M0 40H500 M0 80H500 M0 120H500' stroke='var(--ui-border)' strokeDasharray='3 5' />
                <polygon points={'0,120 ' + points + ' ' + x + ',120'} fill='url(#latency-fill)' />
                <line x1='0' x2='500' y1={120 - limit / 3} y2={120 - limit / 3} stroke='var(--ui-muted)' strokeDasharray='4 4' />
                <polyline key={view} pathLength='1' points={points} fill='none' stroke='currentColor' strokeWidth='2' strokeLinejoin='round' vectorEffect='non-scaling-stroke' />
                <circle cx={x} cy={y} r='4' fill='currentColor' />
                {marker !== undefined && <circle cx={marker * 25} cy={120 - data[marker] / 3} r='4' fill='var(--ui-text)' />}
            </svg>
            <div className='mt-2 flex justify-between font-mono text-xs text-ui-muted'>{[0, 15, 30, 45, 60].map(s => <span key={s}>{s}s</span>)}</div>
        </div>
    )
}
