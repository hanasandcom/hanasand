import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'
import { loadStudio, loadStudioPages, studioPagePath } from '@/utils/studio'
import StudioClient from '../studioClient'
import GameChatBubble from '../gameChatBubble'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const pages = await loadStudioPages()
    const page = pages.find(candidate => studioPagePath(candidate, pages) === `/studio/${slug}`)
    return { title: page ? `${page.title} | Studio | Hanasand` : 'Studio | Hanasand' }
}

export default async function StudioNamedPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const pages = await loadStudioPages()
    const page = pages.find(candidate => studioPagePath(candidate, pages) === `/studio/${slug}`)
    if (!page) notFound()
    if (page.id === 1) redirect('/studio')
    if (page.id === 4) redirect('/studio/buildings/keep')
    const document = await loadStudio(page.id)
    if (!document) notFound()
    const cookieStore = await cookies()
    const token = cookieStore.get('access_token')?.value
    const id = cookieStore.get('id')?.value
    const canEdit = token && id ? await isHanasandOrganizationMember(token, id).catch(() => false) : false
    return <><StudioClient key={page.id} initialDocument={document} canEdit={canEdit} /><GameChatBubble /></>
}
