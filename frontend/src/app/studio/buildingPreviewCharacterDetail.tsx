export function biomeTone(biome: string) {
    const name = biome.toLowerCase()
    if (/glacial|ice|snow|frost|alpine|tundra|arctic/.test(name))
        return 'border-sky-300/25 bg-sky-400/10 text-sky-200'
    if (/reef|ocean|sea|coast|river|lake|aquatic|water/.test(name))
        return 'border-blue-300/25 bg-blue-400/10 text-blue-200'
    if (/desert|dune|sand|salt pan|canyon/.test(name))
        return 'border-amber-300/25 bg-amber-400/10 text-amber-200'
    if (/volcan|ember|ash|lava|kiln/.test(name))
        return 'border-orange-300/25 bg-orange-400/10 text-orange-200'
    return 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200'
}

export function Detail({
    icon,
    label,
    value,
    tone,
}: {
    icon: React.ReactElement
    label: string
    value: string | number
    tone?: string
}) {
    return (
        <div
            className={`flex min-w-0 items-center gap-3 rounded-md border px-4 py-3 ${tone ?? 'border-ui-border bg-ui-canvas'}`}
        >
            <span
                aria-hidden='true'
                className='h-5 w-5 shrink-0 text-ui-secondary [&>svg]:h-5 [&>svg]:w-5'
            >
                {icon}
            </span>
            <span className='min-w-0'>
                <span className={`block text-xs ${tone ?? 'text-ui-secondary'}`}>{label}</span>
                <span className='block truncate text-base font-medium text-ui-primary'>
                    {value}
                </span>
            </span>
        </div>
    )
}
