import { notFound, redirect } from 'next/navigation'
import { villageCatalog } from '../../../villageAssets'

type Props = { params: Promise<{ asset: string }> }

export async function generateMetadata({ params }: Props) {
    const { asset } = await params
    const entry = villageCatalog.find(item => item.slug === asset)
    return { title: entry ? `${entry.label} | Village Buildings | Studio | Hanasand` : 'Village Buildings | Studio | Hanasand' }
}

export default async function VillageAssetPage({ params }: Props) {
    const { asset } = await params
    if (!villageCatalog.some(item => item.slug === asset)) notFound()
    redirect(`/studio/villages/buildings/${asset}`)
}
