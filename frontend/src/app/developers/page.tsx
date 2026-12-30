import Explorer from './explorer'
import { currentOpenApi } from '@/utils/api/currentOpenApi'
import type { Contract } from './reference'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Braces, FileJson } from 'lucide-react'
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

export default async function DevelopersPage() {
    const contract = await loadContract()


    const server = contract.servers?.[0]?.url ?? 'https://api.hanasand.com/api/v1'
    const apiKeyHeader = contract.components?.securitySchemes?.ApiKey?.name ?? 'X-API-Key'
    const typeCommand = 'npx openapi-typescript https://hanasand.com/api/openapi/ti -o src/hanasand-api.d.ts'
    const clientExample = `import createClient from 'openapi-fetch'
import type { paths } from './hanasand-api'

const api = createClient<paths>({
  baseUrl: '${server}',
  headers: { '${apiKeyHeader}': process.env.HANASAND_API_KEY! }
})

const { data, error } = await api.GET('/actors', {
  params: { query: { page: 1, limit: 20 } }
})
if (error) throw new Error(error.error.message)`
    return (
        <main className='min-h-app-viewport bg-ui-canvas text-ui-text'>
            <section className='border-b border-ui-border bg-ui-panel'>
                <div className='mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 md:px-8 lg:flex-row lg:items-center lg:justify-between'>
                    <div className='min-w-0'>
                        <p className='text-xs font-medium text-ui-muted'>Developer documentation</p>
                        <h1 className='mt-1 text-3xl font-medium tracking-tight'>Hanasand APIs</h1>
                        <p className='mt-2 text-sm text-ui-muted'>{contract.info.title} · {contract.info.version}</p>
                    </div>
                    <div className='flex shrink-0 flex-wrap gap-3'>
                        <Link href='/api/openapi/ti' className='inline-flex h-10 items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-4 text-sm font-semibold text-ui-text transition hover:border-ui-primary'><FileJson className='h-4 w-4' />OpenAPI JSON</Link>
                    </div>
                </div>
            </section>

            <Explorer contract={contract} base={server} guides={{
                'api-access': <ApiKeyOnboarding server={server} />,
                'security-monitoring': <MonitoringGuide />,
                clients: <Clients typeCommand={typeCommand} clientExample={clientExample} />,
                webhooks: <Delivery />,
            }} />
        </main>
    )
}

function Clients({ typeCommand, clientExample }: { typeCommand: string, clientExample: string }) {
    return (
        <section id='clients' className='scroll-mt-24 border-b border-ui-border'>
            <div className='mx-auto grid max-w-7xl items-start gap-5 px-4 py-6 md:px-8 lg:grid-cols-2'>
                <div className='grid gap-4'><CodeBlock title='Generate TypeScript types' code={typeCommand} /><div><h2 className='text-lg font-semibold'>Pagination</h2><p className='mt-2 text-sm leading-6 text-ui-muted'>For intelligence collections use <code>page=1</code>, <code>page=2</code>, and so on. Set <code>limit</code> to the number of records per page, up to 100 (default 50). Responses include <code>pagination.totalPages</code> and <code>pagination.nextPage</code>. A null next page means you have reached the end.</p></div></div>
                <CodeBlock title='Typed client' code={clientExample} />
            </div>
        </section>

    )
}

function Delivery() {
    return (
        <section id='webhooks' className='mx-auto grid max-w-7xl scroll-mt-24 gap-3 px-4 py-8 md:px-8'>
            <h2 className='text-2xl font-semibold'>Deliver monitoring alerts</h2>
            <p className='max-w-3xl text-sm leading-6 text-ui-muted'>Sign in and select the organization that owns your watchlist. Add a company or domain, choose a delivery destination and check the delivery history after the next match.</p>
            <div className='flex flex-wrap gap-5 text-sm font-medium'>
                <Link href='/findings' className='underline'>Manage watchlist</Link>
                <Link href='/automation?setup=dwm' className='underline'>Configure delivery</Link>
                <Link href='/findings/delivery' className='underline'>Delivery history</Link>
            </div>
        </section>
    )
}

function CodeBlock({ title, code }: { title: string, code: string }) {
    return <div className='overflow-hidden rounded-lg border border-ui-border bg-ui-panel'><div className='flex items-center justify-between gap-3 border-b border-ui-border/40 px-4 py-3 text-sm font-semibold text-ui-text'><span className='flex items-center gap-2'><Braces className='h-4 w-4 text-ui-primary' />{title}</span><CopyCodeButton value={code} /></div><pre className='overflow-x-auto whitespace-pre-wrap p-4 text-sm leading-6 text-ui-muted'>{code}</pre></div>
}

async function loadContract(): Promise<Contract> {
    try {
        const response = await requestOpenApiDocument()
        if (response.ok) {
            const contract = currentOpenApi(await response.json() as Contract)
            if (contract.info && contract.paths) return contract
        }
    } catch { /* The independently documented services remain available. */ }
    return { info: { title: 'Intelligence schema unavailable', version: 'Showing partial reference' }, paths: {} }
}
