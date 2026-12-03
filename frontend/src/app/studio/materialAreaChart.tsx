const materialColors: Record<string, string> = {
    plaster: '#e8d8b8',
    stone: '#8fa6b8',
    timber: '#ad7247',
    slate: '#4f6f91',
    foliage: '#7ca869',
    detail: '#b99c70',
    fire: '#f28b52',
}

const otherColors = ['#9b83ac', '#70a7a1', '#c2a860']

function displayArea(value: number) {
    return value < 0.1 ? '<0.1' : value < 1 ? value.toFixed(1) : Math.round(value).toLocaleString()
}

function percentage(value: number, total: number) {
    const share = value / total * 100
    return share < 0.1 ? '<0.1%' : `${share.toFixed(1).replace(/\.0$/, '')}%`
}

export default function MaterialAreaChart({ areas }: { areas: Record<string, number> }) {
    const materials = Object.entries(areas).filter(([, area]) => area > 0).sort((a, b) => b[1] - a[1])
    const total = materials.reduce((sum, [, area]) => sum + area, 0)
    if (total === 0) return null
    let covered = 0
    const slices = materials.map(([name, area], index) => {
        const start = covered / total * 100
        covered += area
        const color = materialColors[name] ?? otherColors[index % otherColors.length]
        return { name, area, color, stop: `${color} ${start}% ${covered / total * 100}%` }
    })

    return <section aria-label='Material surface area' className='mt-4 rounded-lg border border-ui-border bg-ui-canvas p-4'>
        <h3 className='font-semibold'>Surface materials</h3>
        <p className='mt-0.5 text-xs text-ui-secondary'>Share of all modeled triangle surfaces, including hidden surfaces</p>
        <div className='mt-4 grid items-center gap-5 sm:grid-cols-[10rem_minmax(0,1fr)]'>
            <div aria-hidden='true' className='flex h-40 w-40 items-center justify-center rounded-full' style={{ background: `conic-gradient(${slices.map(slice => slice.stop).join(', ')})` }}>
                <div className='flex h-24 w-24 flex-col items-center justify-center rounded-full bg-ui-canvas text-center'>
                    <span className='font-semibold tabular-nums'>{Math.round(total).toLocaleString()}</span>
                    <span className='text-xs text-ui-secondary'>m² total</span>
                </div>
            </div>
            <ul className='grid gap-x-4 gap-y-2 sm:grid-cols-2'>
                {slices.map(({ name, area, color }) => <li key={name} className='flex items-start gap-2 text-sm'>
                    <span aria-hidden='true' className='mt-1 h-3 w-3 shrink-0 rounded-sm' style={{ backgroundColor: color }} />
                    <span><span className='block font-medium capitalize'>{name.replaceAll('_', ' ')}</span><span className='text-xs text-ui-secondary'>{displayArea(area)} m² · {percentage(area, total)}</span></span>
                </li>)}
            </ul>
        </div>
    </section>
}
