import Image from 'next/image'
import type { StudioVillageAsset } from './studioNavigationData'

export function VillageAssetDetail({
    selected,
}: {
    selected: StudioVillageAsset;
}) {
    return (
        <article className='min-w-0 overflow-hidden rounded-lg border border-ui-border bg-ui-canvas'>
            <div className='grid min-h-72 place-items-center bg-linear-to-b from-[#263229] to-[#121713] p-6'>
                <Image
                    src={selected.preview}
                    alt={`${selected.label} — ${selected.biome[0]} village artwork`}
                    width={720}
                    height={560}
                    priority
                    unoptimized
                    className='max-h-[55vh] w-full max-w-2xl object-contain drop-shadow-2xl'
                />
            </div>
            <div className='grid gap-3 p-5'>
                <h2 className='text-2xl font-semibold text-ui-text'>
                    {selected.label}
                </h2>
                <p className='text-sm text-ui-secondary'>{selected.description}</p>
                <dl className='grid gap-3 border-t border-ui-border pt-4 sm:grid-cols-2'>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Type
                        </dt>
                        <dd className='mt-1 text-sm capitalize text-ui-text'>
                            {selected.kind}
                        </dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Footprint
                        </dt>
                        <dd className='mt-1 text-sm capitalize text-ui-text'>
                            {selected.footprint}
                        </dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Biome
                        </dt>
                        <dd className='mt-1 text-sm text-ui-text'>
                            {selected.biome.join(' · ')}
                        </dd>
                    </div>
                    <div>
                        <dt className='text-xs uppercase tracking-wide text-ui-secondary'>
                            Signature resource
                        </dt>
                        <dd className='mt-1 text-sm capitalize text-ui-text'>
                            {selected.resource ??
                (selected.farm ? 'Local harvest' : selected.kind)}
                        </dd>
                    </div>
                </dl>
            </div>
        </article>
    )
}
