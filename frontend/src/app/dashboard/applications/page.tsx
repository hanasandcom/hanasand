import ImportRepository from './ImportRepository'
import Link from 'next/link'
import { DashboardPage } from 'hanasand/dashboard'
import { Plus } from 'lucide-react'
import { loadServices } from '../deployments/data'
import Launch from '../deployments/launch'
import {appKey} from './links'
import Applications from './Applications'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Applications'}

export default async function Page({searchParams}: {searchParams: Promise<{app?: string, new?: string, source?: string}>}) {
    const params = await searchParams
    const create = params.new === '1'
    const key = typeof params.app === 'string' ? params.app : ''
    const path = '/applications' + (create ? '?new=1' : key ? '?app=' + encodeURIComponent(key) : '')
    const data = await loadServices('/applications', path)
    const selected = data?.apps.find(a=>appKey(a)===key)
    const deployments = data?.deployments.filter(d=>d.vmName===selected?.vmName).map(d=>({...d, events:[], failureReason:null})) || []
    return <DashboardPage>
        <section className='mx-auto w-full min-w-0 max-w-4xl wrap-anywhere space-y-5 py-6 text-sm'>
            <header className='flex flex-wrap items-center justify-between gap-3'>
                <h1 className='text-2xl font-semibold tracking-tight'><Link href='/applications'>Applications</Link></h1>
                {!create && data?.allowPreview && <Link href='/applications?new=1'
                    className='inline-flex items-center gap-2 rounded-lg bg-ui-text px-3 py-2 font-semibold text-ui-canvas'>
                    <Plus size={17}/> New application</Link>}
            </header>
            {!data ? <p>Exit impersonation to manage applications.</p>
                : !data.allowPreview ? <p>Switch to your personal workspace to manage applications or open
                    {' '}<Link className='underline' href='/deployments'>organization deployments</Link>.</p>
                    : !data.ready ? <p role='status'>Applications unavailable. <Link href={path} className='underline'>Retry</Link></p>
                        : create ? <>
                            <div className='grid gap-1'>
                                <h2 className='text-lg font-semibold'>Deploy an application</h2>
                                <p className='text-ui-muted'>Test privately on a preview VM or choose a running VM for production.</p>
                            </div>
                            <details key={String(params.source)} open={!data.sources.length} className='border-y border-ui-border py-3'>
                                <summary className='cursor-pointer font-medium'>Connect a repository or try a starter</summary>
                                <ImportRepository known={data.sources.map(({name,id,owned,deployable})=>
                                    ({name,id,owned,deployable}))}/>
                                <p className='mt-2 text-xs text-ui-muted'>For private repositories, connect through
                                    {' '}<Link href='/ai' className='underline'>Hanasand AI</Link> and return here.</p>
                            </details>
                            {!!data.sources.length && <Launch key={String(params.source)} {...data} initialSource={params.source}/>}
                        </> : <Applications apps={data.apps} selected={key} key={key}
                            connected={data.sources.some(s=>s.owned && s.deployable)}
                            input={{targets:data.targets?.filter(t=>t.name===selected?.vmName) || [],
                                sources:data.sources.filter(s=>deployments.some(d=>d.conversationId===s.id)).map(s=>({...s,patch:null,variables:[]})),deployments}}/>}
            <footer className='flex flex-wrap gap-5 border-t border-ui-border pt-4 text-ui-muted'>
                {(create || key) && <Link href='/applications'>All applications</Link>}
                <Link href='/deployments'>Deployment history</Link>
                <Link href='/infrastructure'>Infrastructure</Link>
            </footer>
        </section>
    </DashboardPage>
}
