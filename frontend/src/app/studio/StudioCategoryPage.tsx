import Link from 'next/link'
import Image from 'next/image'
import BuildingPreview from './buildingPreview'
import VillageCatalog from './VillageCatalog'
import StudioDecorationCategory from './StudioDecorationCategory'
import SettlementCatalog from './SettlementCatalog'
import { loadStudioCatalogData, studioCategoryTitle } from './studioNavigationData'

export default async function StudioCategoryPage({
    section,
    topic,
    selectedSlug,
}: {
    section: string;
    topic: string;
    selectedSlug?: string;
}) {
    const catalogs = await loadStudioCatalogData()
    if (section === 'towns' && topic === 'buildings') {
        return <VillageCatalog entries={catalogs.villages} selectedSlug={selectedSlug} />
    }
    if (section === 'towns' && topic === 'villages') {
        return <SettlementCatalog entries={catalogs.settlements} selectedSlug={selectedSlug} />
    }
    const key = `${section}/${topic}`
    const entries = catalogs.studioCatalogItems[key] ?? []
    const selected = entries.find((entry) => entry.slug === selectedSlug)
    const isCharacterGroup = section === 'enemies' &&
    (topic === 'characters' || topic === 'minions')
    const topicTitle = studioCategoryTitle(topic)
    const title = selected?.label ?? topicTitle
    if (section === 'base' && topic === 'decorations') {
        return <StudioDecorationCategory entries={entries} selectedSlug={selectedSlug} />
    }
    if (section === 'enemies' && topic === 'structures') {
        return (
            <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
                <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>
                    Structures
                </h1>
                <div className='mt-6'>
                    <BuildingPreview
                        catalog='structures'
                        initialSelected={selectedSlug ?? entries[0]?.slug}
                        initialStructureData={catalogs.enemyStructureEntries}
                    />
                </div>
            </main>
        )
    }
    return (
        <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
            <nav
                aria-label='Breadcrumb'
                className='mb-6 flex items-center gap-2 text-sm text-ui-secondary'
            >
                <Link href='/studio' className='hover:text-ui-text'>
                    Overview
                </Link>
                <span aria-hidden='true'>/</span>
                <Link
                    href={`/studio/${section}/${topic}`}
                    className='hover:text-ui-text'
                >
                    {topicTitle}
                </Link>
                {selected && (
                    <>
                        <span aria-hidden='true'>/</span>
                        <span>{title}</span>
                    </>
                )}
            </nav>
            <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>
                {topicTitle}
            </h1>
            <section
                aria-label={`${title} catalog`}
                className={[
                    'mt-6 grid gap-4 rounded-xl border border-ui-border bg-ui-panel p-4',
                    'md:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.7fr)]',
                ].join(' ')}
            >
                <nav
                    aria-label={`${topic} entries`}
                    className='max-h-[65vh] overflow-y-auto'
                >
                    <h2 className='mb-2 px-2 text-sm font-semibold text-ui-secondary'>
                        {entries.length ? `${entries.length} entries` : 'Entries'}
                    </h2>
                    {entries.length
                        ? (
                            <ul className='grid gap-1'>
                                {entries.map((entry) => {
                                    const href = `/studio/${section}/${topic}/${entry.slug}`
                                    const thumbnail = isCharacterGroup
                                        ? (entry.thumbnail ??
                      `/characters/thumbnails/${entry.slug}.webp`)
                                        : undefined
                                    return (
                                        <li key={entry.slug}>
                                            <Link
                                                href={href}
                                                aria-current={selectedSlug === entry.slug ? 'page' : undefined}
                                                className={`flex min-w-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${
                                                    selectedSlug === entry.slug
                                                        ? 'bg-ui-primary/10 font-semibold text-ui-primary'
                                                        : 'text-ui-muted hover:bg-ui-canvas hover:text-ui-text'
                                                }`}
                                            >
                                                <span className='min-w-0'>{entry.label}</span>
                                                {thumbnail && (
                                                    <Image
                                                        src={thumbnail}
                                                        alt=''
                                                        aria-hidden='true'
                                                        width={48}
                                                        height={48}
                                                        unoptimized
                                                        loading={entry.slug === selectedSlug ? 'eager' : 'lazy'}
                                                        className={[
                                                            'h-12 w-12 shrink-0 rounded-md border border-ui-border/50 bg-ui-canvas p-0.5',
                                                            'object-contain',
                                                        ].join(' ')}
                                                    />
                                                )}
                                            </Link>
                                        </li>
                                    )
                                })}
                            </ul>
                        )
                        : (
                            <p className='px-2 py-3 text-sm text-ui-secondary'>
                                No entries have been added yet.
                            </p>
                        )}
                </nav>
                {isCharacterGroup && selected
                    ? (
                        <BuildingPreview
                            catalog='characters'
                            titleOverride={topic === 'minions' ? 'Minions' : undefined}
                            initialSelected={selected.slug}
                            onlyIds={entries.map((entry) => entry.slug)}
                            showList={false}
                        />
                    )
                    : (
                        <article className='flex min-h-56 flex-col justify-center rounded-lg border border-ui-border bg-ui-canvas p-6'>
                            <h2 className='text-xl font-semibold text-ui-text'>
                                {selected?.label ??
                  (entries.length ? `Select a ${topic.slice(0, -1)} entry` : title)}
                            </h2>
                            <p className='mt-2 max-w-xl text-sm text-ui-secondary'>
                                {selected?.description ??
                  (entries.length
                      ? `Choose an entry from the ${topic.toLowerCase()} list.`
                      : `The ${topic.toLowerCase()} catalog is ready for its entries.`)}
                            </p>
                        </article>
                    )}
            </section>
        </main>
    )
}
