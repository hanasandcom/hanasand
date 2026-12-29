import { cookies } from 'next/headers'
import BrowserPageClient from './browser/pageClient'
import { browserApiBase, productionBrowserApiBase } from './browser/browserSetup'
import { sanitizeHistory } from './browser/historyData'
import { PublicChecks } from './browser/PublicChecks'

async function preload(path: string, headers?: Headers) {
    try {
        const response = await fetch(browserApiBase + '/browser/' + path, {
            headers, redirect:'error', signal:AbortSignal.timeout(1500),
            ...(headers ? {cache:'no-store' as const} : {next:{revalidate:30}}),
        })
        return response.ok ? await response.json() : null
    } catch { return null }
}

export default async function SandboxApplication() {
    const jar = await cookies()
    const session = jar.get('access_token') || jar.get('browser_access_token')
    const [activity, personal] = await Promise.all([
        preload('global-activity'),
        session && browserApiBase === productionBrowserApiBase
            ? preload('runs',new Headers({cookie:session.name+'='+encodeURIComponent(session.value)}))
            : null,
    ])
    const initialData = {history:sanitizeHistory(personal?.runs || []), quota:null, stats:null}
    return <PublicChecks initial={Array.isArray(activity?.sites) ? activity.sites : null}>
        <BrowserPageClient initialData={initialData} />
    </PublicChecks>
}
