import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { getUserShares } from '@/utils/share/getUserShares'
import tokenIsValid from '@/utils/proxy/tokenIsValid'
import getProjects from '@/utils/projects/getProjects'
import getVMs from '@/utils/vms/fetch/getVMs'
import dateSortValue from '@/utils/date/dateSortValue'

export type Resource = {
    name: string
    href: string
    kind: 'VM' | 'Container' | 'Host' | 'Repository' | 'Workspace'
    detail: string
    status: string
    updated: number
}

export async function inventory() {
    const session = await cookies()
    const id = session.get('id')?.value
    const token = session.get('access_token')?.value
    if (!id || !token) redirect('/login?path=/resources')
    const request = await headers()
    if (session.get('impersonating_id') || session.get('impersonation_token') || request.has('x-impersonating-id')
        || request.has('x-impersonation-token')) return null

    if (!(await tokenIsValid(token, id)).valid) return null
    const organizationId = await activeOrganizationId()
    const [machines, projects, shares] = await Promise.all([
        getVMs(id, token, id, undefined, organizationId),
        getProjects({ id, token }).catch(() => []),
        getUserShares({ id, token, organizationId }),
    ])
    const items: Resource[] = []
    for (const vm of machines || []) {
        if (vm.deleted_at) continue
        items.push({
            name: vm.display_name || vm.name,
            href: '/vms/' + encodeURIComponent(vm.name),
            kind: /container/i.test(vm.type) ? 'Container' : 'VM',
            detail: [vm.display_name && vm.name, vm.primary_host, vm.config_image_os].filter(Boolean).join(' · '),
            status: vm.instance_missing ? 'Missing' : (vm.status || 'Unknown').toLowerCase(),
            updated: dateSortValue(vm.last_used || vm.created),
        })
    }
    for (const project of projects) items.push({
        name: project.alias, href: '/p/' + encodeURIComponent(project.alias), kind: 'Repository',
        detail: project.file_count + (project.file_count === 1 ? ' file' : ' files'),
        status: '', updated: dateSortValue(project.last_updated),
    })
    if (Array.isArray(shares)) for (const share of shares) items.push({
        name: share.alias || share.path || share.id, href: '/s/' + encodeURIComponent(share.id), kind: 'Workspace',
        detail: share.alias ? share.path || '' : '', status: share.locked ? 'Locked' : '', updated: dateSortValue(share.timestamp),
    })
    return { organization: Boolean(organizationId), items: items.sort((a,b)=>b.updated-a.updated), machinesAvailable: machines !== null,
        sharesAvailable: Array.isArray(shares) }
}
