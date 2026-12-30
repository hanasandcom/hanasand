import type { TiActorIntelligenceProfile } from '@/utils/ti/actorIntelligence'

type Props = { regions: string[]; actor: TiActorIntelligenceProfile; compact?: boolean }

export default function MapCoverageFallback({ regions }: Props) {
    if (!regions.length) return null
    return <p data-ti-geo-coverage-fallback='true' className='text-sm text-ui-muted'>
        <span className='font-medium text-ui-text'>Reported regions</span> · {[...new Set(regions)].join(', ')}
    </p>
}
