import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'
import { loadStudio } from '@/utils/studio'
import { buildingPath } from '@/utils/buildingPath'
import { loadStudioBuildingsServer } from '@/utils/studioBuildings.server'
import StudioClient from '../../studioClient'
import GameChatBubble from '../../gameChatBubble'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ building: string }> }

export async function generateMetadata({ params }: Props) {
    const { building } = await params
    const entry = (await loadStudioBuildingsServer()).find(
        (candidate) =>
            buildingPath(candidate.name) === `/studio/buildings/${building}`,
    )
    return {
        title: entry
            ? `${entry.name} | Buildings | Studio | Hanasand`
            : 'Buildings | Studio | Hanasand',
    }
}

export default async function StudioBuildingPage({ params }: Props) {
    const { building } = await params
    if (building === 'lumberyard') redirect('/studio/buildings/lumbermill')
    if (building === 'small-house' || building === 'house')
        redirect('/studio/buildings/townhouse')
    if (building === 'farm-and-garden') redirect('/studio/buildings/farm')
    if (building === 'alliance-keep') redirect('/studio/buildings/clan-castle')
    if (
        building === 'clan-castle-village' ||
    building === 'clan-castle-stronghold'
    )
        redirect('/studio/buildings/clan-castle')
    const entry = (await loadStudioBuildingsServer()).find(
        (candidate) =>
            buildingPath(candidate.name) === `/studio/buildings/${building}`,
    )
    if (!entry) notFound()
    const document = await loadStudio(4)
    if (!document) notFound()
    const cookieStore = await cookies()
    const token = cookieStore.get('access_token')?.value
    const id = cookieStore.get('id')?.value
    const canEdit =
        token && id
            ? await isHanasandOrganizationMember(token, id).catch(() => false)
            : false
    return (
        <>
            <StudioClient
                key={document.id}
                initialDocument={document}
                canEdit={canEdit}
                initialBuildingId={entry.id}
            />
            <GameChatBubble />
        </>
    )
}
