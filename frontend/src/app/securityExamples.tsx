import { useState } from 'react'
import { ArrowDown, Check, Globe, LockKeyhole, ShieldAlert, Wheat } from 'lucide-react'

type Props = { view: number }

const requests = [
    ['14:23:08', 200, '/menu', 43, 'Menu served from cache'],
    ['14:23:09', 404, '/pastries', 12, 'Broken link in the navigation'],
    ['14:23:11', 200, '/pickup', 812, 'Waiting for available pickup times'],
    ['14:23:13', 503, '/orders', 1250, 'Order service unavailable'],
    ['14:23:17', 200, '/orders', 86, 'Order service recovered'],
] as const

export function LogStream({ view }: Props) {
    const rows = requests.filter(([, status, , ms]) => view === 0 || (view === 1 ? status >= 400 : ms >= 500))
    const [active, select] = useState(0)
    return (
        <div>
            <p className='mb-2 font-mono text-ui-muted'>{['GET · 5 requests', 'status ≥ 400', 'duration ≥ 500 ms'][view]}</p>
            <ul>{rows.map(([time, status, path, ms], index) => (
                <li key={time}>
                    <button aria-pressed={index === active} onClick={() => select(index)}
                        className='flex min-h-9 w-full items-center gap-[4%] rounded-md px-1 font-mono hover:bg-ui-raised aria-pressed:bg-ui-raised'>
                        <span className='text-ui-muted'>{time}</span>
                        <span className={status >= 400 ? 'text-ui-danger' : ''}>{status}</span>
                        {path}<span className='ml-auto text-ui-muted'>{ms}ms</span>
                    </button>
                </li>
            ))}</ul>
            <p className='mt-3 border-t border-ui-border pt-3' aria-live='polite'>{rows[active][4]}</p>
        </div>
    )
}

const hops = [
    ['301', 'go.example/pickup', 'Permanent redirect'],
    ['302', 'bakery.example/order', 'Temporary redirect'],
    ['200', 'checkout.example/menu', 'Page loaded'],
] as const

export function Sandbox({ view }: Props) {
    if (view === 1) return (
        <div className='overflow-hidden rounded-lg border border-ui-border'>
            <p className='flex items-center gap-2 bg-ui-raised p-3 font-mono'><Globe size={14} />checkout.example/menu</p>
            <div className='grid justify-items-center gap-2 bg-[#fff2d9] px-3 py-6 text-[#542311]'>
                <Wheat size={32} /><strong className='font-serif text-2xl'>Fjord Bakery</strong>
                <p>Pickup orders open at 08:00</p>
            </div>
            <p className='px-3 py-2 text-xs text-ui-muted'>Page capture · Scripts disabled in preview</p>
        </div>
    )
    if (view === 2) return (
        <div>
            <p className='mb-4 flex justify-between'>Request timeline <span className='text-ui-muted'>420 ms</span></p>
            {['/pickup', '/order', '/menu', '/style.css', '/logo.svg'].map((path, i) => (
                <div key={path} className='flex items-center gap-3 py-2 font-mono'>
                    <span className='w-20'>{path}</span>
                    <div className='grow border-x border-ui-border'>
                        <div className='h-2 rounded-sm bg-ui-danger' style={{ marginLeft: [0, 10, 25, 65, 65][i] + '%', width: [10, 15, 40, 35, 14][i] + '%' }} />
                    </div>
                </div>
            ))}
        </div>
    )
    return (
        <ol>
            {hops.map(([status, url, action], i) => (
                <li key={url}>
                    {i > 0 && <ArrowDown className='my-1 ml-4 text-ui-muted' size={17} />}
                    <div className='flex items-center gap-3'>
                        <span className='rounded-lg border border-ui-border px-2 py-2 font-mono'>{status}</span>
                        <div><p className='font-mono'>{url}</p><p className='text-ui-muted'>{action}</p></div>
                    </div>
                </li>
            ))}
        </ol>
    )
}

export function Password({ view }: Props) {
    const prefix = view ? 'A8F26' : '5BAA6'
    const Icon = view ? Check : ShieldAlert
    return (
        <div>
            <p className='mb-3 flex items-center gap-2'><LockKeyhole size={16} />Sample hash</p>
            <div className='flex items-center gap-1 rounded-lg border border-ui-border bg-ui-canvas p-3 font-mono text-lg'>
                <span className='tracking-widest text-ui-danger'>{prefix}</span>
                <span aria-label='Remaining characters hidden' className='truncate tracking-widest text-ui-muted'>{'•'.repeat(35)}</span>
            </div>
            <div className='my-4 flex justify-between gap-2 text-ui-muted'>
                <span>Sent for lookup <strong className='block font-mono text-ui-danger'>{prefix}</strong></span>
                <span className='text-right'>Kept on device <strong className='block text-ui-text'>35 characters</strong></span>
            </div>
            <div className='flex items-start gap-3 border-t border-ui-border pt-4'>
                <Icon className={view ? 'shrink-0' : 'shrink-0 text-ui-danger'} size={20} />
                <div><strong>{view ? 'No match in this sample' : 'Found in a leak'}</strong>
                    <p className='mt-1 text-ui-muted'>{view ? 'Use a unique password for each account.' : 'Change it everywhere you used it.'}</p>
                </div>
            </div>
        </div>
    )
}
