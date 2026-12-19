import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { lookupConsoleVm } from '@/utils/vms/lookupConsoleVm'
import { issueVmConsoleWorkspaceTicket } from '@/utils/vms/consoleWorkspaceTicket'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, context: { params: Promise<{ name: string }> }) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    const { name } = await context.params
    const organizationId = await activeOrganizationId()
    const vm = await lookupConsoleVm(name, organizationId, session)
    if (vm.status !== 200) {
        const error = vm.status === 404 ? 'VM not found in this workspace.'
            : vm.status === 401 ? 'VM console authorization failed.' : 'VM console is unavailable.'
        return NextResponse.json({ error }, { status: vm.status, headers: { 'cache-control': 'no-store' } })
    }

    try {
        const ticket = issueVmConsoleWorkspaceTicket({ vm: vm.name, userId: session.identity.id, token: session.identity.token, organizationId })
        return NextResponse.json({ ticket }, { headers: { 'cache-control': 'no-store', pragma: 'no-cache' } })
    } catch {
        return NextResponse.json({ error: 'VM console is unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
}
