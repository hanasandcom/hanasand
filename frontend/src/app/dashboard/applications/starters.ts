export const starters = [
    {kind:'site', name:'React website', repo:'docker/welcome-to-docker', detail:'Try a single-page site on port 3000.'},
    {kind:'service', name:'Go web service', repo:'docker/docker-gs-ping', detail:'Test a JSON health check at /health on port 8080.'},
] as const

export type KnownSource = {name: string, id: string, owned: boolean, deployable: boolean}

export function connectedSource(known: KnownSource[], root: string) {
    const matches = known.filter(source=>source.name.toLowerCase()===root.toLowerCase())
    const usable = matches.filter(source=>source.owned && source.deployable)
    if (!matches.length) return {action:'connect'} as const
    if (usable.length===1) return {action:'select', id:usable[0].id} as const
    return {action:'review'} as const
}

export function launchSettings(id: string) {
    return '/applications?new=1&source='+encodeURIComponent(id)
}
