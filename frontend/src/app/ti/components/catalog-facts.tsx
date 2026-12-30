import type { actorBrief } from '@/utils/ti/actorBrief'

export default function CatalogFacts({ brief }: { brief: NonNullable<ReturnType<typeof actorBrief>> }) {
    const rows = [
        { title: 'Campaigns', path: 'campaigns', items: brief.campaigns },
        { title: 'Software', path: 'software', items: brief.software },
        { title: 'Techniques', path: 'techniques', items: brief.techniques },
    ].filter(row => row.items.length)
    if (!brief.referenceId || !rows.length) return null
    return <section className='grid gap-2'>
        <h2 className='font-semibold'>MITRE ATT&amp;CK <span className='text-xs text-ui-muted'>{brief.version}</span></h2>
        {rows.map(row => <details key={row.path} className='border-b border-ui-border py-2' open={row.items.length <= 6}>
            <summary className='cursor-pointer text-sm'>{row.title} · {row.items.length}</summary>
            <div className='mt-2 grid max-h-72 gap-1 overflow-auto text-sm sm:grid-cols-2'>
                {row.items.map(item => <a key={item.id} className='rounded-md px-2 py-1 hover:bg-ui-raised'
                    href={'https://attack.mitre.org/' + row.path + '/' + item.id.replace('.', '/') + '/'}>
                    <span className='mr-2 font-mono text-xs text-ui-muted'>{item.id}</span>{item.name}
                    {item.start && <span className='ml-2 text-xs text-ui-muted'>{item.start.slice(0, 10)}</span>}
                </a>)}
            </div>
        </details>)}
    </section>
}
