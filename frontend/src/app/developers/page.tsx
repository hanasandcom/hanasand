import type { Metadata } from 'next'
import Link from 'next/link'
import { Braces, FileJson, KeyRound, ShieldCheck } from 'lucide-react'
import { buildRouteMetadata } from '../seo'
import { requestOpenApiDocument } from '@/app/api/openapi/upstream'
import CopyCodeButton from './copyCodeButton'
import MonitoringGuide from './monitoringGuide'
import ApiKeyOnboarding from './apiKeyOnboarding'

export const metadata: Metadata = buildRouteMetadata({
    title: 'Developers',
    description: 'Set up an organization key, send security events, search threat intelligence and configure alert delivery.',
    path: '/developers',
    keywords: ['hanasand developers', 'threat intelligence api', 'public intelligence api'],
})

type OpenApiOperation = { operationId?: string, summary?: string, description?: string, security?: Array<Record<string, unknown>>, requestBody?: { content?: { 'application/json'?: { schema?: { $ref?: string } } } }, responses?: Record<string, { description?: string } | { $ref?: string }> }
type OpenApiDocument = { info: { title: string, version: string, description?: string }, servers?: Array<{ url: string }>, paths: Record<string, Partial<Record<'get' | 'post', OpenApiOperation>>>, components?: { securitySchemes?: { ApiKey?: { name?: string } }, responses?: Record<string, { description?: string }> } }

export default async function DevelopersPage() {
    const contract = await loadContract()
    if (!contract) return <Unavailable />

    const server = contract.servers?.[0]?.url ?? 'https://api.hanasand.com/api/v1'
    const endpoints = Object.entries(contract.paths).flatMap(([path, methods]) => (['get', 'post'] as const).flatMap(method => {
        const operation = methods[method]
        return operation ? [{ method: method.toUpperCase(), path, summary: operation.summary ?? operation.operationId ?? path, access: operationAccessLabel(operation.security), scope: `${method.toUpperCase()} /api/v1${path}` }] : []
    }))
    const firstProtected = endpoints.find(endpoint => endpoint.method === 'GET' && endpoint.access !== 'Anonymous') ?? endpoints[0]
    const apiKeyHeader = contract.components?.securitySchemes?.ApiKey?.name ?? 'X-API-Key'
    const requestExample = `curl "${server}${firstProtected.path}?page=1&limit=20" \\\n  -H "${apiKeyHeader}: $HANASAND_API_KEY"`
    const typeCommand = 'npx openapi-typescript https://hanasand.com/api/openapi/ti -o src/hanasand-api.d.ts'
    const clientExample = `import createClient from 'openapi-fetch'
import type { paths } from './hanasand-api'

const api = createClient<paths>({
  baseUrl: '${server}',
  headers: { '${apiKeyHeader}': process.env.HANASAND_API_KEY! }
})

const { data, error } = await api.GET('${firstProtected.path}', {
  params: { query: { page: 1, limit: 20 } }
})
if (error) throw new Error(error.error.message)`
    const errorRows = Object.entries(contract.components?.responses ?? {}).filter(([name]) => ['BadRequest', 'Unauthorized', 'Forbidden', 'RateLimited', 'InternalError', 'Unavailable'].includes(name))

    return (
        <main className='min-h-app-viewport bg-ui-canvas text-ui-text'>
            <section className='border-b border-ui-border bg-ui-panel'>
                <div className='mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 md:px-8 lg:flex-row lg:items-center lg:justify-between'>
                    <div className='min-w-0'>
                        <p className='text-sm font-semibold uppercase text-ui-primary'>API v{contract.info.version}</p>
                        <h1 className='mt-1 text-2xl font-semibold tracking-normal md:text-3xl'>{contract.info.title}</h1>
                    </div>
                    <div className='flex shrink-0 flex-wrap gap-3'>
                        <div id='api-key-header-action' />
                        <Link href='/api/openapi/ti' className='inline-flex h-11 items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-4 text-sm font-semibold text-ui-text transition hover:border-ui-primary'><FileJson className='h-4 w-4' />OpenAPI JSON</Link>
                    </div>
                </div>
            </section>

            <nav aria-label='Developer guides' className='mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-3 px-4 py-4 text-sm font-medium md:px-8'>
                <Link href='#api-access'>Get a key</Link>
                <Link href='#security-monitoring'>Send security events</Link>
                <Link href='#endpoints'>Intelligence endpoints</Link>
                <Link href='#clients'>TypeScript client</Link>
                <Link href='#webhooks'>Alert delivery</Link>
            </nav>
            <ApiKeyOnboarding server={server} />

            <MonitoringGuide />

            <section className='border-b border-ui-border'>
                <div className='mx-auto grid max-w-7xl items-start gap-5 px-4 py-6 md:px-8 lg:grid-cols-2'>
                    <CodeBlock title='Intelligence API request' code={requestExample} />
                    <div className='rounded-lg border border-ui-border bg-ui-panel p-5'>
                        <div className='flex items-center gap-2'><KeyRound className='h-5 w-5 text-ui-primary' /><h2 className='text-lg font-semibold'>Intelligence API authentication</h2></div>
                        <p className='mt-3 text-sm leading-7 text-ui-muted'>Check the method and path in your key scopes before running the example. An event intake key alone cannot read intelligence. You can also <Link href='/ti' className='underline'>search in the browser</Link>.</p>
                        <p className='mt-3 text-sm leading-7 text-ui-muted'>Send a provisioned key in <code className='font-semibold text-ui-text'>{apiKeyHeader}</code>. Single search is anonymously rate-limited; batch search and most collection routes accept an exact method-and-route key scope or an authenticated session. Organization-specific alerts require an organization API key.</p>
                        <p className='mt-3 text-sm leading-7 text-ui-muted'>Responses include <code>X-Request-Id</code> and quota headers. API responses are <code>no-store</code>; a batch returns HTTP 207 when one or more queries fail.</p>
                    </div>
                </div>
            </section>

            <section id='endpoints' className='scroll-mt-24 border-b border-ui-border bg-ui-panel'>
                <div className='mx-auto max-w-7xl px-4 py-6 md:px-8'>
                    <h2 className='text-2xl font-semibold'>Endpoints</h2>
                    <div className='mt-5 overflow-x-auto rounded-lg border border-ui-border'>
                        <table className='w-full min-w-[820px] text-left text-sm'>
                            <thead className='bg-ui-raised text-ui-muted'><tr><th className='p-3'>Method</th><th className='p-3'>Path</th><th className='p-3'>Purpose</th><th className='p-3'>Access</th><th className='p-3'>Key scope</th></tr></thead>
                            <tbody>{endpoints.map(endpoint => <tr key={`${endpoint.method}:${endpoint.path}`} className='border-t border-ui-border'><td className='p-3 font-semibold text-ui-success'>{endpoint.method}</td><td className='p-3 font-mono'>{endpoint.path}</td><td className='p-3'>{endpoint.summary}</td><td className='p-3 text-ui-muted'>{endpoint.access}</td><td className='p-3 font-mono text-xs text-ui-muted'>{endpoint.access === 'Anonymous' ? 'None' : endpoint.scope}</td></tr>)}</tbody>
                        </table>
                    </div>
                </div>
            </section>

            <section id='clients' className='scroll-mt-24 border-b border-ui-border'>
                <div className='mx-auto grid max-w-7xl items-start gap-5 px-4 py-6 md:px-8 lg:grid-cols-2'>
                    <div className='grid gap-4'><CodeBlock title='Generate TypeScript types' code={typeCommand} /><div><h2 className='text-lg font-semibold'>Pagination</h2><p className='mt-2 text-sm leading-6 text-ui-muted'>Use <code>page=1</code>, <code>page=2</code>, and so on. Set <code>limit</code> to the number of records per page, up to 100 (default 50). Responses include <code>pagination.totalPages</code> and <code>pagination.nextPage</code>. A null next page means you have reached the end.</p></div></div>
                    <CodeBlock title='Typed client' code={clientExample} />
                </div>
            </section>

            <section className='border-b border-ui-border bg-ui-panel'>
                <div className='mx-auto grid max-w-7xl items-start gap-6 px-4 py-6 md:px-8 lg:grid-cols-2'>
                    <div><h2 className='text-2xl font-semibold'>Errors</h2><div className='mt-4 grid gap-2'>{errorRows.map(([name, response]) => <div key={name} className='grid grid-cols-[8rem_1fr] gap-3 border-b border-ui-border py-3 text-sm'><code className='font-semibold'>{name}</code><span className='text-ui-muted'>{response.description}</span></div>)}</div></div>
                    <div className='flex gap-3'><ShieldCheck className='mt-1 h-5 w-5 shrink-0 text-ui-primary' /><div><h2 className='font-semibold'>Response contents</h2><p className='mt-2 text-sm leading-6 text-ui-muted'>Public responses exclude raw stolen material, restricted locators, customer tenant data, secrets, and internal object references.</p></div></div>
                </div>
            </section>

            <section id='webhooks' className='mx-auto grid max-w-7xl scroll-mt-24 gap-3 px-4 py-8 md:px-8'>
                <h2 className='text-2xl font-semibold'>Deliver monitoring alerts</h2>
                <p className='max-w-3xl text-sm leading-6 text-ui-muted'>Sign in and select the organization that owns your watchlist. Add a company or domain, choose a delivery destination and check the delivery history after the next match.</p>
                <div className='flex flex-wrap gap-5 text-sm font-medium'>
                    <Link href='/findings' className='underline'>Manage watchlist</Link>
                    <Link href='/automation?setup=dwm' className='underline'>Configure delivery</Link>
                    <Link href='/findings/delivery' className='underline'>Delivery history</Link>
                </div>
            </section>
        </main>
    )
}

function CodeBlock({ title, code }: { title: string, code: string }) {
    return <div className='overflow-hidden rounded-lg border border-ui-border bg-ui-panel'><div className='flex items-center justify-between gap-3 border-b border-ui-border/40 px-4 py-3 text-sm font-semibold text-ui-text'><span className='flex items-center gap-2'><Braces className='h-4 w-4 text-ui-primary' />{title}</span><CopyCodeButton value={code} /></div><pre className='overflow-x-auto whitespace-pre-wrap p-4 text-sm leading-6 text-ui-muted'>{code}</pre></div>
}

function operationAccessLabel(security: OpenApiOperation['security']) {
    if (security?.length === 0) return 'Anonymous'
    const schemes = new Set((security ?? []).flatMap(requirement => Object.keys(requirement)))
    const apiKey = schemes.has('ApiKey')
    const session = schemes.has('SessionBearer') || schemes.has('SessionId')
    if (apiKey && session) return 'API key or session'
    if (apiKey) return 'API key'
    if (session) return 'Session'
    return 'Authenticated'
}

async function loadContract(): Promise<OpenApiDocument | null> {
    try {
        const response = await requestOpenApiDocument()
        if (!response.ok) return null
        const contract = await response.json() as OpenApiDocument
        return contract.info && contract.paths ? contract : null
    } catch {
        return null
    }
}

function Unavailable() {
    return <main className='min-h-app-viewport bg-ui-canvas px-4 py-16 text-ui-text'><div className='mx-auto max-w-3xl rounded-lg border border-ui-border bg-ui-panel p-8'><FileJson className='h-6 w-6 text-ui-warning' /><h1 className='mt-4 text-3xl font-semibold'>API reference unavailable</h1><p className='mt-3 text-ui-muted'>The live API contract could not be loaded. Try again later.</p><div className='mt-4' id='api-key-header-action' /></div><ApiKeyOnboarding server='https://api.hanasand.com/api/v1' /><MonitoringGuide /></main>
}
