import { createHash } from 'node:crypto'

const backup = /^backup-\d{13}-[0-9a-f]{8}$/
export function parseIntent(value: unknown, vm: string, service: string) {
    if (!value || typeof value !== 'object' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(vm) ||
        vm.startsWith('preview-') || !/^[a-z0-9-]{1,48}$/.test(service)) return
    const { engine, action, confirm, snapshot } = value as Record<string, unknown>
    if (engine !== 'postgres' && engine !== 'redis') return
    if (typeof action !== 'string' ||
        !['create','status','backup','restore','reveal','start','rotate','schedule','pause'].includes(action)) return
    if (action==='restore' && (typeof snapshot!=='string' || !backup.test(snapshot))) return
    if (action!=='status' && confirm!==action+' '+engine+' '+vm+'/'+service) return
    const network = 'hdb-'+createHash('sha256').update(vm+'/'+service).digest('hex').slice(0,24)
    return {engine, action, network, snapshot:action==='restore'?String(snapshot):''}
}
export type Intent = NonNullable<ReturnType<typeof parseIntent>>

export function parseStatus(raw: string) {
    const data = JSON.parse(raw)
    if (!['absent','offline','ready'].includes(data.state) || !Array.isArray(data.backups) ||
        data.backups.length>3 || data.backups.some((s: unknown)=>typeof s!=='string' || !backup.test(s))) throw Error()
    return { ...(data.interrupted===true?{interrupted:true}:{}), state:String(data.state), backups:data.backups as string[] }
}
