import { notFound, redirect } from 'next/navigation'
import StudioCategoryPage from '../../../StudioCategoryPage'
import {
    loadStudioCatalogData,
    studioCategories,
    studioCategoryTitle,
} from '../../../studioNavigationData'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string; topic: string; item: string }> }

async function findItem(section: string, topic: string, slug: string) {
    if (
        !Object.hasOwn(studioCategories, section) ||
    !(studioCategories as Record<string, readonly string[]>)[section].includes(
        topic,
    )
    )
        return undefined
    const { studioCatalogItems } = await loadStudioCatalogData()
    return studioCatalogItems[`${section}/${topic}`]?.find(
        (item) => item.slug === slug,
    )
}

export async function generateMetadata({ params }: Props) {
    const { slug, topic, item } = await params
    const entry = await findItem(slug, topic, item)
    return {
        title: entry
            ? `${entry.label} | ${studioCategoryTitle(topic)} | Studio | Hanasand`
            : 'Studio | Hanasand',
    }
}

export default async function StudioCatalogItemRoute({ params }: Props) {
    const { slug, topic, item } = await params
    if (slug === 'enemies' && topic === 'buildings')
        redirect(`/studio/enemies/structures/${item}`)
    if (slug === 'villages' && topic === 'buildings')
        redirect(`/studio/towns/buildings/${item}`)
    if (!(await findItem(slug, topic, item))) notFound()
    return (
        <StudioCategoryPage section={slug} topic={topic} selectedSlug={item} />
    )
}
