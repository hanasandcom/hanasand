import { getCookie } from 'hanasand/cookies'
import getVMs from '@/utils/vms/fetch/getVMs'
import postVM from '@/utils/vms/fetch/postVM'

export function isPreview(name: string) {
    return /^preview-[a-f0-9]{20}$/.test(name)
}

export async function provisionPreview(report: (status: string) => void, signal: AbortSignal) {
    const user = getCookie('id')
    if (!user) throw Error('Sign in again before creating a preview.')
    const name = 'preview-'+crypto.randomUUID().replaceAll('-','').slice(0,20)
    report('Provisioning '+name+'…')
    const created = await postVM({name, services:['docker'], deployment_preview:true})
    if (created.status!==201) throw Error(created.message)
    if (created.vm?.name!==name || created.vm.owner!==user || created.vm.organization_id)
        throw Error('Could not verify the new machine. Check your VM inventory.')
    for (let attempt=0; attempt<60; attempt++) {
        await new Promise(resolve=>setTimeout(resolve,5000))
        signal.throwIfAborted()
        if (getCookie('id')!==user) throw Error('Account changed. Check your VM inventory.')
        const vm: VM | undefined = (await getVMs(user))?.find(entry=>entry.name===name)
        if (!vm) continue
        if (vm.deleted_at || vm.owner!==user || vm.organization_id || !vm.can_manage) break
        if (vm.status?.toLowerCase()==='running' && !vm.instance_missing) return name
        if (vm.status?.toLowerCase()==='error') throw Error(vm.status_reason || 'Preview setup failed. Remove the VM below.')
    }
    throw Error('Preview launch paused. Check '+name+' in your VM inventory and retry when ready.')
}
