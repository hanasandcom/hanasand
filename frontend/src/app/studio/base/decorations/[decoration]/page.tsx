import { notFound } from 'next/navigation'
import DecorationCatalogPage from '../../../DecorationCatalogPage'
import { decorationCatalog } from '../../../decorationCatalog'

type Props = { params: Promise<{ decoration: string }> }

export async function generateMetadata({ params }: Props) {
    const { decoration } = await params
    const item = decorationCatalog.find(entry => entry.slug === decoration)
    return { title: item ? `${item.label} | Decorations | Studio | Hanasand` : 'Studio | Hanasand' }
}

export default async function DecorationRoute({ params }: Props) {
    const { decoration } = await params
    if (!decorationCatalog.some(entry => entry.slug === decoration)) notFound()
    return <DecorationCatalogPage selectedSlug={decoration} />
}
