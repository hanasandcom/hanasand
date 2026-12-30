import { ArrowDown, Boxes, Database, Globe, Layers, Server } from 'lucide-react'
import type { ComposePlan } from './composePlan'

type Props = { plan: ComposePlan, change: (fields: Partial<ComposePlan>) => void }

function Count({ value, label, min, max, set }: {
    value: number, label: string, min: number, max: number, set: (next: number) => void,
}) {
    const button = 'h-9 w-9 rounded-md bg-ui-panel text-lg disabled:opacity-30'
    return <div className='flex items-center justify-center gap-3'>
        <button type='button' className={button} aria-label={'Remove one ' + label} disabled={value <= min}
            onClick={() => set(value - 1)}>−</button>
        <span aria-live='polite' className='min-w-6 text-center font-mono text-lg'>{value}</span>
        <button type='button' className={button} aria-label={'Add one ' + label} disabled={value >= max}
            onClick={() => set(value + 1)}>+</button>
    </div>
}

export default function ComposeDiagram({ plan, change }: Props) {
    const box = 'grid content-center justify-items-center gap-2 rounded-xl border border-ui-border bg-ui-raised p-3 text-center'
    const services = [
        { key: 'redis', Icon: Layers, title: 'Redis', detail: 'Disposable cache' },
        { key: 'postgres', Icon: Database, title: 'PostgreSQL', detail: 'Persistent volume' },
    ] as const
    const arrow = <ArrowDown aria-hidden className='mx-auto my-1 text-ui-muted' size={18}/>
    return <section aria-label='Compose service diagram' className='min-w-0 rounded-xl bg-ui-panel p-4 text-xs'>
        <div className={box}>
            <Globe size={18} className='text-ui-primary'/>
            <strong>Nginx · {plan.expose ? 'VM network' : 'Loopback'} · {plan.port || '—'}</strong>
            <span className='text-ui-muted'>Fewest active connections</span>
        </div>
        {arrow}
        <div className='grid gap-3 sm:grid-cols-2'>
            <div className={box}>
                <strong>Web replicas · {plan.container || '—'}</strong>
                <div className='flex flex-wrap justify-center gap-1 text-ui-primary'>
                    {Array.from({ length: plan.replicas }, (_, i) => <Server aria-hidden key={i} size={17}/>)}
                </div>
                <Count label='web replica' value={plan.replicas} min={1} max={6} set={replicas => change({ replicas })}/>
            </div>
            <div className={box}>
                <strong>Background workers</strong>
                <div className='flex flex-wrap justify-center gap-1 text-ui-primary'>
                    {plan.workers ? Array.from({ length: plan.workers }, (_, i) => <Boxes aria-hidden key={i} size={17}/>)
                        : <span className='text-ui-muted'>Optional · Dockerfile.worker</span>}
                </div>
                <Count label='worker' value={plan.workers} min={0} max={4} set={workers => change({ workers })}/>
            </div>
        </div>
        {plan.redis || plan.postgres ? arrow : <p className='my-3 text-center text-ui-muted'>Add shared services</p>}
        <div className='grid gap-3 sm:grid-cols-2'>
            {services.map(({ key, Icon, title, detail }) => <button type='button' key={key} aria-pressed={plan[key]}
                className={box + ' aria-pressed:border-ui-primary aria-pressed:text-ui-primary'}
                onClick={() => change({ [key]: !plan[key] })}>
                <Icon size={19}/><strong>{plan[key] ? 'Remove' : 'Add'} {title}</strong>
                <span className='text-ui-muted'>{detail}</span>
            </button>)}
        </div>
    </section>
}
