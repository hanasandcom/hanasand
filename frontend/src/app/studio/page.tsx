import { cookies } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { redirect } from 'next/navigation'
import { loadStudio, loadStudioPages, studioPagePath } from '@/utils/studio'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'
import StudioClient from './studioClient'
import GameChatBubble from './gameChatBubble'

export const metadata = { title: 'Studio | Hanasand' }
export const dynamic = 'force-dynamic'

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
    const raw = (await searchParams).page
    const page = raw === undefined ? 1 : Number(raw)
    if (!Number.isSafeInteger(page) || page < 1 || page > 32767) notFound()
    const cookieStore = await cookies()
    const token = cookieStore.get('access_token')?.value
    const id = cookieStore.get('id')?.value
    const document = await loadStudio(page)
    if (!document) notFound()
    if (page !== 1) redirect(studioPagePath(document, await loadStudioPages()))
    const canEdit = token && id ? await isHanasandOrganizationMember(token, id).catch(() => false) : false
    return <><div className='mx-auto max-w-6xl px-4 pt-6 md:px-8'><Link href='/game/shop' className='inline-flex rounded-lg border border-ui-border px-4 py-2 text-sm font-semibold text-ui-text hover:bg-ui-raised'>Game shop</Link></div><StudioClient key={page} initialDocument={document} canEdit={canEdit} /><GameChatBubble /></>
}
