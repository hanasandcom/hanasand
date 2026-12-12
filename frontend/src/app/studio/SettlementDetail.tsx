import Image from 'next/image'
import Link from 'next/link'
import { Award, HandCoins } from 'lucide-react'
import type { StudioSettlementAsset } from './studioNavigationData'

export function StatusMark({
    status,
    labeled = false,
}: {
    status: 'Claimable' | 'Earned';
    labeled?: boolean;
}) {
    const Icon = status === 'Claimable' ? HandCoins : Award
    return (
        <span
            className='inline-flex shrink-0 items-center gap-1.5 text-ui-primary'
            aria-label={status}
            title={status}
        >
            <Icon aria-hidden='true' className='h-4 w-4' />
            {labeled && <span className='text-xs font-semibold'>{status}</span>}
        </span>
    )
}

export function SettlementDetail({
    selected,
}: {
    selected: StudioSettlementAsset;
}) {
    return (
        <article className='min-w-0 overflow-hidden rounded-lg border border-ui-border bg-ui-canvas'>
            <div className='grid min-h-72 place-items-center bg-linear-to-b from-[#263229] to-[#121713] p-6'>
                <Image
                    src={selected.preview}
                    alt={`${selected.label} representative building`}
                    width={720}
                    height={560}
                    priority
                    unoptimized
                    className='max-h-[55vh] w-full max-w-2xl object-contain drop-shadow-2xl'
                />
            </div>
            <div className='grid gap-3 p-5'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                    <h2 className='text-2xl font-semibold text-ui-text'>
                        {selected.label}
                    </h2>
                    <StatusMark status={selected.acquisition} labeled />
                </div>
                <p className='text-sm text-ui-secondary'>{selected.description}</p>
                <dl className='grid gap-3 border-t border-ui-border pt-4 sm:grid-cols-2'>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Settlement size
                        </dt>
                        <dd className='mt-1 text-sm text-ui-text'>
                            {selected.size} · {selected.buildingCount} buildings
                        </dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Level
                        </dt>
                        <dd className='mt-1 text-sm text-ui-text'>{selected.level}</dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Biome
                        </dt>
                        <dd className='mt-1 text-sm text-ui-text'>{selected.biome}</dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Village features
                        </dt>
                        <dd className='mt-1 text-sm text-ui-text'>
                            {[
                                selected.wall && 'Protective walls',
                                selected.farm && 'Farms and fields',
                            ]
                                .filter(Boolean)
                                .join(' · ') || 'Open settlement'}
                        </dd>
                    </div>
                </dl>
                <div className='border-t border-ui-border pt-4'>
                    <h3 className='text-xs font-semibold uppercase tracking-wide text-ui-secondary'>
                        Local building mix
                    </h3>
                    <ul className='mt-2 grid gap-2 sm:grid-cols-3'>
                        {selected.buildingMix.map((building) => (
                            <li key={building.slug}>
                                <Link
                                    href={`/studio/towns/buildings/${building.slug}`}
                                    className='flex min-w-0 items-center gap-2 rounded-md border border-ui-border
                                        px-2 py-1.5 hover:bg-ui-panel'
                                >
                                    <Image
                                        src={building.preview}
                                        alt=''
                                        aria-hidden='true'
                                        width={36}
                                        height={36}
                                        unoptimized
                                        loading='lazy'
                                        className='h-9 w-9 shrink-0 object-contain'
                                    />
                                    <span className='min-w-0'>
                                        <span className='block truncate text-xs font-medium text-ui-text'>
                                            {building.label}
                                        </span>
                                        <span className='block text-[11px] text-ui-secondary'>
                                            {building.count}×
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </article>
    )
}
