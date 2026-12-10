import Link from 'next/link'
import BuildingPreview from './buildingPreview'
import DecorationList from './DecorationList'
import { decorationCatalog } from './decorationCatalog'

export default function DecorationCatalogPage({ selectedSlug }: { selectedSlug?: string }) {
    const selected = decorationCatalog.find(entry => entry.slug === selectedSlug)
    const previewEntry = selected ?? decorationCatalog[0]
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
                <Link href='/studio/base/decorations' className='hover:text-ui-text'>
                    Decorations
                </Link>
                {selected && (
                    <>
                        <span aria-hidden='true'>/</span>
                        <span>{selected.label}</span>
                    </>
                )}
            </nav>
            <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>Decorations</h1>
            <section
                aria-label='Decorations catalog'
                className={[
                    'mt-6 grid gap-4 rounded-xl border border-ui-border bg-ui-panel p-4',
                    'md:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.7fr)]',
                ].join(' ')}
            >
                <DecorationList entries={decorationCatalog} selectedSlug={selectedSlug} />
                <div className='min-w-0'>
                    <BuildingPreview
                        catalog='buildings'
                        initialSelected={previewEntry.slug}
                        onlyIds={decorationCatalog.map(entry => entry.slug)}
                        showList={false}
                    />
                </div>
            </section>
        </main>
    )
}
