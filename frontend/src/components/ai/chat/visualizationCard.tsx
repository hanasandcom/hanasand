'use client'

import { lazy, Suspense, useState } from 'react'
import { chartScale, validCard, type Datum, type Panel, type Section } from './visualization'

const OrbitScene = lazy(() => import('./orbitScene'))

const tones = {
    neutral: 'text-ui-text', positive: 'text-ui-success', warning: 'text-ui-warning', negative: 'text-ui-danger',
}
const number = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12 })

function display(item: Datum, unit?: string) {
    if (item.value === undefined) return ''
    return number.format(item.value) + (unit === '%' ? '%' : unit ? ' ' + unit : '')
}

export function VisualizationCard({ artifact }: { artifact: AIArtifact }) {
    if (!validCard(artifact)) return null
    const { subtitle, sections } = artifact.data
    return <section aria-label={artifact.title} data-visualization='1'
        className='my-4 min-w-0 overflow-hidden rounded-2xl border border-ui-border bg-ui-panel text-sm [overflow-wrap:anywhere]'>
        <header className='px-4 py-3'>
            <h3 className='text-base font-semibold tracking-tight'>{artifact.title}</h3>
            {subtitle && <p className='mt-1 text-ui-muted'>{subtitle}</p>}
        </header>
        {sections.map((section, index) => <section key={index} data-section={section.type}
            className='space-y-3 border-t border-ui-border p-4 tabular-nums'>
            {section.title && <h4 className='font-semibold'>{section.title}</h4>}
            <SectionBody section={section} />
        </section>)}
    </section>
}

function SectionBody({ section }: { section: Panel }) {
    if (section.type === 'scene3d') return <Suspense fallback={
        <div className='aspect-[4/3] max-h-96' role='status'>Loading 3D view…</div>
    }>
        <OrbitScene objects={section.objects} title={section.title} />
    </Suspense>
    if (section.type === 'drawing') return <svg role='img' aria-label={section.title || 'Drawing'}
        viewBox={`0 0 ${section.width} ${section.height}`} className='max-h-[65dvh] w-full' strokeLinejoin='round' strokeLinecap='round'>
        {section.elements.map((el, i) => el.type === 'path'
            ? <path key={i} d={el.commands.map(cmd => cmd.join(' ')).join(' ')}
                fill={el.fill ?? 'none'} stroke={el.stroke} strokeWidth={el.strokeWidth ?? 2} />
            : <text key={i} x={el.x} y={el.y} dominantBaseline='text-before-edge'
                fill={el.fill ?? 'currentColor'} fontSize={el.size ?? 16}>{el.text}</text>)}
    </svg>
    const { type, items, unit } = section
    if (type === 'line' || type === 'bars') return <Chart section={section} />
    if (type === 'metrics') return <dl className='grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2'>
        {items.map((item, i) => <div key={i} className='rounded-xl bg-ui-raised p-3'>
            <dt className='text-xs text-ui-muted'>{item.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold tracking-tight ${tones[item.tone ?? 'neutral']}`}>{display(item, unit)}</dd>
            {item.detail && <dd className='mt-1 text-xs text-ui-muted'>{item.detail}</dd>}
        </div>)}
    </dl>
    if (type === 'table') return <table className='w-full table-fixed text-left'>
        <tbody>{items.map((item, i) => <tr key={i} className='border-b border-ui-border last:border-0'>
            <th scope='row' className='py-2 pr-2 font-medium'>{item.label}</th>
            {items.some(row => row.value !== undefined) && <td className={tones[item.tone ?? 'neutral']}>{display(item, unit)}</td>}
            {items.some(row => row.detail) && <td className='py-2 text-ui-muted'>{item.detail}</td>}
        </tr>)}</tbody>
    </table>
    return <ol>{items.map((item, i) => <li key={i} className='flex items-start gap-3 py-1.5'>
        <span className={`grid size-6 shrink-0 place-items-center rounded-full bg-ui-raised text-xs ${tones[item.tone ?? 'neutral']}`}>
            {i + 1}
        </span>
        {item.detail ? <details className='min-w-0'>
            <summary className='cursor-pointer py-0.5'>{item.label} {display(item, unit)}</summary>
            <p className='py-1 text-ui-muted'>{item.detail}</p>
        </details> : <span>{item.label} {display(item, unit)}</span>}
    </li>)}</ol>
}

function Chart({ section: { items, unit, type } }: { section: Section }) {
    const [selected, select] = useState(0)
    const current = items[selected] ?? items[0]
    const { points, zero } = chartScale(items)
    const x = (i: number) => (i + 0.5) * 100 / items.length
    const line = type === 'line'
    return <div className='space-y-2'>
        <div className={line ? 'relative flex h-36' : 'space-y-1'}>
            {line && <svg aria-hidden='true' viewBox='0 0 100 100' preserveAspectRatio='none'
                className='pointer-events-none absolute inset-x-0 inset-y-3 h-[calc(100%-1.5rem)] w-full overflow-visible'>
                {[0, 25, 50, 75, 100].map(y => <path key={y} d={`M0 ${y}H100`} stroke='currentColor'
                    opacity='.12' vectorEffect='non-scaling-stroke' />)}
                <polyline points={points.map((p, i) => x(i) + ',' + (100 - p)).join(' ')}
                    fill='none' stroke='currentColor' strokeWidth='2' strokeLinejoin='round' vectorEffect='non-scaling-stroke' />
            </svg>}
            {items.map((item, i) => <button key={i} type='button' aria-pressed={item === current}
                aria-label={item.label + ' ' + display(item, unit)} onFocus={() => select(i)} onClick={() => select(i)}
                onPointerEnter={() => select(i)}
                className={line ? 'relative min-w-0 flex-1 rounded-lg hover:bg-current/5'
                    : 'grid w-full grid-cols-[minmax(0,1fr)_2fr_minmax(0,1fr)] items-center gap-2 rounded-lg py-1 text-left'}>
                {line ? <span className='absolute inset-x-0 inset-y-3'>
                    <span style={{ bottom: points[i] + '%' }} className={[
                        'absolute left-1/2 size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-current',
                        tones[item.tone ?? 'neutral'], item === current ? 'ring-4 ring-current/20' : '',
                    ].join(' ')} />
                </span> : <>
                    <span>{item.label}</span>
                    <span className='relative h-2 rounded-full bg-ui-raised'>
                        <span className='absolute h-full border-l border-ui-muted' style={{ left: zero + '%' }} />
                        <span className={`absolute h-full rounded-full bg-current ${tones[item.tone ?? 'neutral']}`}
                            style={{ left: Math.min(points[i], zero) + '%', width: Math.abs(points[i] - zero) + '%' }} />
                    </span>
                    <span className='text-right'>{display(item, unit)}</span>
                </>}
            </button>)}
        </div>
        {line && <div className='flex justify-between gap-2 text-xs text-ui-muted'>
            <span>{items[0].label}</span>{items.length > 1 && <span>{items[items.length - 1].label}</span>}
        </div>}
        <div aria-live='polite' className='rounded-lg bg-ui-raised px-3 py-2'>
            <strong>{current.label} · {display(current, unit)}</strong>
            {current.detail && <p className='text-ui-muted'>{current.detail}</p>}
        </div>
    </div>
}
