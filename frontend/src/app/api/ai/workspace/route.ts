import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { getUserShares } from '@/utils/share/getUserShares'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const session = await requireApiSession(request, { timeoutMs: 1500, retries: 0 })
    if ('response' in session) return session.response

    const { id, token } = session.identity
    if (request.nextUrl.searchParams.get('view') === 'draft') {
        const key = request.nextUrl.searchParams.get('id')
        if (!key || !/^[0-9a-f-]{36}$/.test(key)) return NextResponse.json({}, {status:400})
        const workspace = await getAiWorkspace({ id, token })
        if (workspace.authStatus!=='ready') return NextResponse.json({}, {status:503})
        const reply = workspace.conversations.filter(c=>c.ownerId===id && !c.archivedAt)
            .flatMap(c=>c.messages || []).filter(m=>m.role==='assistant' && !m.pending && !m.error && m.content.includes(key))
            .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0]
        return NextResponse.json({content:reply?.content.slice(0,4000) || ''},{headers:{'Cache-Control':'no-store'}})
    }
    if (request.nextUrl.searchParams.get('view') === 'failures') {
        const workspace = await getAiWorkspace({ id, token })
        if (workspace.authStatus !== 'ready') return NextResponse.json({}, {status: 503})
        const failures = workspace.deployments.filter(d=>d.status==='failed' || d.status==='blocked')
            .map(({id,serviceName,status,updatedAt,conversationId})=>({id,serviceName,status,updatedAt,conversationId}))
        return NextResponse.json({ failures }, { headers: { 'cache-control': 'no-store' } })
    }
    const [workspace, shares, canUseChatGPT] = await Promise.all([
        getAiWorkspace({ id, token }),
        getUserShares({ id, token }),
        isHanasandOrganizationMember(token, id, session.identity).catch(() => false),
    ])

    if (workspace.authStatus === 'unauthorized') {
        return NextResponse.json({ error: 'Your session expired. Sign in again.' }, { status: 401 })
    }

    return NextResponse.json({
        workspace,
        shares: Array.isArray(shares) ? shares : [],
        canUseChatGPT,
    }, { headers: { 'cache-control': 'no-store' } })
}
