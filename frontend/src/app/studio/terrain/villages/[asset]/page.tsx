import { notFound, redirect } from 'next/navigation'
import { loadStudioCatalogData } from '../../../studioNavigationData'

type Props = { params: Promise<{ asset: string }> }

export async function generateMetadata({ params }: Props) {
    const { asset } = await params
    const catalogs = await loadStudioCatalogData()
    const entry = catalogs.settlements.find(item => item.slug === asset) ?? catalogs.villages.find(item => item.slug === asset)
    return { title: entry ? `${entry.label} | Towns | Studio | Hanasand` : 'Towns | Studio | Hanasand' }
}

export default async function VillageAssetPage({ params }: Props) {
    const { asset } = await params
    const catalogs = await loadStudioCatalogData()
    if (catalogs.settlements.some(item => item.slug === asset)) redirect(`/studio/towns/villages/${asset}`)
    if (catalogs.villages.some(item => item.slug === asset)) redirect(`/studio/towns/buildings/${asset}`)
    notFound()
}
