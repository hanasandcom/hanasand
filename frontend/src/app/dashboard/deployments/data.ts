import { detectLaunch } from '../applications/deliveryModel'
import config from '@/config'
import { operations } from '../activity/operations'
import { canDeploySource } from '@/utils/ai/deploymentSource'
import { latestPatch } from './incident'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import getVMs from '@/utils/vms/fetch/getVMs'
import { workspaceRepositoryId } from '@/components/ai/workbench/workspaceMetadata'
import { detectEnvPlaceholders } from '@/components/ai/workbenchPaneDeployProfile'

async function applicationIndex(id: string, token: string): Promise<Parameters<typeof operations>[0] | null> {
    try {
        const response = await fetch(config.url.api + '/service-console/applications', {
            headers: {id, Authorization: 'Bearer ' + decodeURIComponent(token)},
            cache: 'no-store', signal: AbortSignal.timeout(5000),
        })
        const rows = response.ok ? await response.json() : null
        return Array.isArray(rows) ? rows : null
    } catch { return null }
}

export async function loadServices(path: '/deployments' | '/infrastructure' | '/applications', returnTo: string = path) {
    const session = await cookies()
    const id = session.get('id')?.value
    const token = session.get('access_token')?.value
    if (!id || !token) redirect('/login?path='+encodeURIComponent(returnTo))
    const request = await headers()
    if (session.get('impersonating_id') || session.get('impersonation_token') || request.has('x-impersonating-id')
        || request.has('x-impersonation-token')) return null

    const organization = await activeOrganizationId()
    const [workspace, machines, index] = await Promise.all([
        getAiWorkspace({id, token}), getVMs(id,token,id,undefined,organization),
        path === '/applications' && !organization && !returnTo.includes('?new=') ? applicationIndex(id, token) : [],
    ])
    const targets = machines?.filter(vm=>!vm.deleted_at).map(vm=>({
        personal:!organization && vm.owner===id && vm.created_by===id && !vm.organization_id,
        name:vm.name, label:vm.display_name || vm.name, host:vm.primary_host || 'Unassigned',
        standby:vm.failover_enabled ? vm.failover_host : null,
        status:vm.instance_missing?'missing':vm.status?.toLowerCase() || 'unknown',
        kind:/container/i.test(vm.type)?'Container':'VM',
        cpu:vm.limits_cpu, memory:vm.limits_memory, os:vm.config_image_os,
        manageable:vm.can_manage!==false && !vm.instance_missing,
    })) ?? null
    const sources = workspace.conversations.flatMap(chat=>{
        const repo = workspace.repositories.find(r=>r.id===workspaceRepositoryId(chat))
        if (!repo || chat.archivedAt || chat.collaboration?.role==='reviewer') return []
        return [{id:chat.id,name:repo.fullName,title:chat.title,
            branch:repo.branch,repositoryId:repo.id,deployable:canDeploySource(repo),gitlab:repo.fullName.startsWith('gitlab.com/'),owned:repo.ownerId===id,
            patch:path!=='/infrastructure' ? latestPatch(chat.messages || []) : null,
            profile:detectLaunch(repo.files ?? [],repo.stackType==='fastify_postgres'||repo.stackType==='fastify_worker_redis'),
            variables:repo.files?detectEnvPlaceholders(repo):[],
            api:repo.stackType==='fastify_postgres'||repo.stackType==='fastify_worker_redis'}]
    })
    const deployments = workspace.deployments.slice().sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt))
    const apps = path === '/applications' && !organization && workspace.authStatus === 'ready'
        ? operations(index ?? [], workspace.repositories, id) : []
    return {apps, allowPreview:!organization, targets, sources, deployments, releases:workspace.releases, quota:workspace.deployQuota, ready:index !== null && workspace.authStatus==='ready'}
}

export type Services = Omit<NonNullable<Awaited<ReturnType<typeof loadServices>>>, 'apps'>
