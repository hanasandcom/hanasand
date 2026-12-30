export function detectLaunch(files: {path: string, content: string}[] = [], api = false) {
    const find = (name: string) => files.find(file=>file.path===name)?.content?.slice(0,65536) || ''
    let packages: Record<string, unknown> = {}
    try {
        const manifest = JSON.parse(find('package.json'))
        packages = {...manifest.devDependencies, ...manifest.dependencies}
    } catch { /* Partial mirrors may omit the manifest. */ }
    const docker = find('Dockerfile')
    const ports = [...docker.matchAll(/^EXPOSE\s+([1-9]\d{0,4})(?:\/tcp)?\s*$/gmi)].map(m=>Number(m[1]))
    const exposed = ports.length===1 && ports[0]<=65535 ? ports[0] : undefined
    const python = find('requirements.txt')+'\n'+find('pyproject.toml')
    const framework = packages.next ? 'Next.js' : packages.fastify || api ? 'Fastify' : packages.express ? 'Express'
        : /\bfastapi\b/i.test(python) ? 'FastAPI' : /\bdjango\b/i.test(python) ? 'Django'
            : find('go.mod') ? 'Go' : docker ? 'Docker' : ''
    const path = docker.match(/^HEALTHCHECK\s+.*?http:\/\/(?:localhost|127\.0\.0\.1):\d+(\/[\w/-]*)(?=\s|$)/im)?.[1]
    return {framework, port:exposed ?? (api ? 3001 : ['FastAPI','Django'].includes(framework) ? 8000 : framework==='Go' ? 8080 : 3000),
        health:path && !path.includes('//') ? path : api ? '/ready' : '/'}
}

export function suggestion(service: string, vm: string) {
    return ('app-'+service+'-'+vm).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/-+/g,'-').slice(0,40).replace(/-+$/,'')
}

export type DeliveryEvent = {id: string, status: string, started: string, finished?: string}
export function historyStats(events: DeliveryEvent[]) {
    const passed = events.filter(e=>e.status==='running')
    const failed = events.filter(e=>e.status==='failed' || e.status==='blocked')
    const seconds = passed.flatMap(e=>{
        const duration = Date.parse(e.finished || '')-Date.parse(e.started)
        return Number.isFinite(duration) && duration>=0 ? [duration/1000] : []
    }).sort((a,b)=>a-b)
    const mid = Math.floor(seconds.length/2)
    return {passed:passed.length, failed:failed.length, median:seconds.length ?
        Math.round((seconds[mid]+seconds[Math.floor((seconds.length-1)/2)])/2) : null}
}
