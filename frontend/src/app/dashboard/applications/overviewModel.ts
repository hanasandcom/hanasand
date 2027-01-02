export const services = {
    launch: 'Launch', gateway: 'Gateway', web: 'Web', worker: 'Worker', postgres: 'PostgreSQL', redis: 'Redis',
    database: 'Bundled PostgreSQL', cache: 'Bundled Redis',
}
export type Unit = {
    role: keyof typeof services, running: number, total: number, unhealthy: number, restarts: number,
    cpu: number | null, memory: number | null,
}
export type Overview = {
    release: {branch: string, revision: string, environment: string, latest: boolean} | null
    probe: {status: number | null, cpu: number | null, memory: number | null, latency: number | null, at: string} | null
    incidents: {at: string, status: string}[]
    domains: {site: string, port: number, domain: string | null}[]
    services?: Unit[]
    gateway?: number | null
    edges?: [Unit['role'],Unit['role']][]
    checkedAt?: string
}
export function addresses(data: Overview | undefined, website?: string) {
    const raw = data?.domains.flatMap(d=>[d.domain,d.site]) ?? [website]
    return [...new Set(raw.filter((host): host is string=>!!host && host.length<=253 &&
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)))]
}
export function serviceState(row: Unit) {
    return row.running===0 ? 'Stopped' : row.unhealthy>0 ? 'Unhealthy' : row.running<row.total ? 'Partial' : 'Running'
}
export const metric = (n: number | null | undefined,unit: string) => typeof n==='number' && Number.isFinite(n)
    ? n.toLocaleString(undefined,{maximumFractionDigits:1})+unit : '—'

export function routesFor(data: Overview, role: Unit['role'], launchPort?: number) {
    const port = role==='launch' ? launchPort : role==='gateway' ? data.gateway : null
    if (!port || launchPort===data.gateway) return []
    return addresses({...data,domains:data.domains.filter(d=>d.port===port)})
}
