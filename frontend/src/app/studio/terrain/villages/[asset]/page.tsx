import { notFound, redirect } from 'next/navigation'
import { villageCatalog } from '../../../villageAssets'
import { settlementCatalog } from '../../../settlementAssets'

type Props = { params: Promise<{ asset: string }> }

export async function generateMetadata({ params }: Props) {
    const { asset } = await params
    const entry = settlementCatalog.find(item => item.slug === asset) ?? villageCatalog.find(item => item.slug === asset)
    return { title: entry ? `${entry.label} | Towns | Studio | Hanasand` : 'Towns | Studio | Hanasand' }
}

export default async function VillageAssetPage({ params }: Props) {
    const { asset } = await params
    if (settlementCatalog.some(item => item.slug === asset)) redirect(`/studio/towns/villages/${asset}`)
    if (villageCatalog.some(item => item.slug === asset)) redirect(`/studio/towns/buildings/${asset}`)
    notFound()
}
