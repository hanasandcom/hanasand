import { getCookie } from 'hanasand/cookies'

import postVM from '@/utils/vms/fetch/postVM'
import type { VmPublicService, VmPublicServicesResponse } from '@/utils/vms/fetch/publicServices'
import type { nextFiles } from './nextFiles'

async function personal<T>(path: string, body?: object): Promise<T> {
    const response = await fetch('/api/backend/' + path, {
        method: body ? 'POST' : 'GET', cache: 'no-store',
        headers: { 'x-personal-preview': '1', 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json()
    if (!response.ok) throw Error(data.error || 'Check your personal workspace.')
    return data
}

export async function createInstance(files: ReturnType<typeof nextFiles>, user: string) {
    const name = 'preview-' + crypto.randomUUID().replaceAll('-', '').slice(0, 20)
    const created = await postVM({
        name, services: ['nodejs'], deployment_preview: true, organization_id: null,
        resources: { cpu: '1', memory: '2GiB', disk: '20GiB' }, project_files: files,
    })
    if (created.status !== 201) throw Error(created.message)
    if (created.vm?.name !== name || created.vm.owner !== user || created.vm.organization_id)
        throw Error('Check the new instance in your personal workspace.')
    return name
}

export async function waitForBuild(name: string, user: string, report: (message: string) => void) {
    for (let attempt = 0; attempt < 180; attempt++) {
        if (getCookie('id') !== user) throw Error('Sign in to the original account.')
        let vm: VM | undefined
        try {
            const instances = await personal<VM[]>('vms/' + encodeURIComponent(user))
            vm = instances.find(item => item.name === name)
        } catch (error) {
            if (attempt >= 179) throw error
            report('Connection interrupted. Checking the same instance again…')
            await new Promise(resolve => setTimeout(resolve, 5000))
            continue
        }
        if (!vm && attempt >= 2) throw Error('Instance missing. Check your personal workspace or disconnect this preview.')
        if (vm) {
            if (vm.deleted_at || vm.owner !== user || vm.organization_id || !vm.can_manage)
                throw Error('Check instance ownership in your personal workspace.')
            const state = vm.status?.toLowerCase()
            if (state === 'running' && !vm.instance_missing) return
            if (state === 'error') throw Error(vm.status_reason || 'Build failed. Check the instance logs.')
            if (state === 'stopped') throw Error('Start the instance and try again.')
            report(vm.status_reason || 'Building Next.js on your instance…')
        }
        await new Promise(resolve => setTimeout(resolve, 5000))
    }
    throw Error('Build still pending. Check the instance before retrying.')
}

export async function publish(vm: string, name: string) {
    if (!/^[a-z0-9][a-z0-9-]{0,39}[a-z0-9]$/.test(name)) throw Error('Use 2–41 lowercase letters, numbers or interior hyphens.')
    const path = 'vm/' + encodeURIComponent(vm) + '/public-services'
    const { services, canManage } = await personal<VmPublicServicesResponse>(path)
    if (!canManage) throw Error('You need management access to publish this app.')
    const existing = services.find(s => s.name === name)
    const service = existing || await personal<VmPublicService>(path, { type: 'http', name, port: 3000 })
    if (service?.hostname !== name + '.hanasand.com' || service.type !== 'http' || service.port !== 3000)
        throw Error('Could not confirm this address. Check public services on the instance.')
    // OpenResty refreshes the service map every five seconds. Avoid a cached redirect to the home page.
    if (!existing) await new Promise(resolve => setTimeout(resolve, 6000))
    return 'https://' + service.hostname
}
