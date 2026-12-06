import { notFound } from 'next/navigation'
import VillageCatalog from '../../../VillageCatalog'
import { villageCatalog } from '../../../villageAssets'

type Props = { params: Promise<{ asset: string }> }

export async function generateMetadata({ params }: Props) {
    const { asset } = await params
    const entry = villageCatalog.find(item => item.slug === asset)
    return { title: entry ? `${entry.label} | Villages | Studio | Hanasand` : 'Villages | Studio | Hanasand' }
}

export default async function VillageAssetPage({ params }: Props) {
    const { asset } = await params
    if (!villageCatalog.some(item => item.slug === asset)) notFound()
    return <VillageCatalog selectedSlug={asset} />
}
