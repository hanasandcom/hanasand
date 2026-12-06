import { notFound, redirect } from 'next/navigation'
import StudioCategoryPage from '../../StudioCategoryPage'
import { studioCategories, studioCategoryTitle } from '../../studioNavigationData'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string; topic: string }> }

function isCategory(section: string, topic: string) {
    return Object.hasOwn(studioCategories, section) && (studioCategories as Record<string, readonly string[]>)[section].includes(topic)
}

export async function generateMetadata({ params }: Props) {
    const { slug, topic } = await params
    if (!isCategory(slug, topic)) return { title: 'Studio | Hanasand' }
    return { title: `${studioCategoryTitle(topic)} | ${studioCategoryTitle(slug)} | Studio | Hanasand` }
}

export default async function StudioCategoryRoute({ params }: Props) {
    const { slug, topic } = await params
    if (slug === 'enemies' && topic === 'buildings') redirect('/studio/enemies/structures')
    if (slug === 'villages') redirect(`/studio/towns/${topic}`)
    if (!isCategory(slug, topic)) notFound()
    return <StudioCategoryPage section={slug} topic={topic} />
}
