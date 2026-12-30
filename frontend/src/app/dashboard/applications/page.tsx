import ImportRepository from './ImportRepository'
import Link from 'next/link'
import { DashboardPage } from 'hanasand/dashboard'
import { Rocket, Globe, GitBranch, Boxes } from 'lucide-react'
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
        <section className='mx-auto w-full max-w-4xl space-y-5 py-6 text-sm'>
            <header className='flex flex-wrap items-center justify-between gap-3'>
                <h1 className='text-3xl font-bold tracking-tight'><Link href='/applications'>Applications</Link></h1>
                {!create && data?.allowPreview && <Link href='/applications?new=1'
                    className='inline-flex items-center gap-2 rounded-xl bg-ui-text px-4 py-3 font-semibold text-ui-canvas'>
                    <Rocket size={17}/> New application</Link>}
            </header>
            {!data ? <p>Exit impersonation to manage applications.</p>
                : !data.allowPreview ? <p>Switch to your personal workspace to manage applications or open
                    {' '}<Link className='underline' href='/deployments'>organization deployments</Link>.</p>
                    : !data.ready ? <p role='status'>Applications unavailable. <Link href={path} className='underline'>Retry</Link></p>
                        : create ? <>
                            <h2 className='text-xl font-semibold'>Deploy an application</h2>
                            <ol className='grid gap-3 sm:grid-cols-3'>
                                <li className='rounded-xl bg-ui-panel p-4'><GitBranch className='mb-3' size={20}/>
                                    <strong>1. Connect code</strong><p>Import public GitHub code here. For private access, use
                                        {' '}<Link href='/ai' className='underline'>Hanasand AI</Link>, then return here.</p></li>
                                <li className='rounded-xl bg-ui-panel p-4'><Boxes className='mb-3' size={20}/>
                                    <strong>2. Test privately</strong><p>Preview VMs stay private. Choose a regular running VM to publish. Check the container port and health path.</p></li>
                                <li className='rounded-xl bg-ui-panel p-4'><Globe className='mb-3' size={20}/>
                                    <strong>3. Publish</strong><p>On a regular VM, open the running application to configure a public route and verify HTTPS.</p></li>
                            </ol>
                            <ImportRepository known={data.sources.map(source=>source.name)}/>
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
