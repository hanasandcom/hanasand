import Link from 'next/link'
import { Check, ArrowUpRight, Circle } from 'lucide-react'
import { DashboardPage } from 'hanasand/dashboard'
import { inventory } from '../resources/inventory'
import { loadAutomations } from '@/utils/automations/server'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { cookies } from 'next/headers'

export const metadata = {title:'Set up workspace'}

export default async function Setup() {
    const session = await cookies()
    const [data,checks,ai] = await Promise.all([inventory(),loadAutomations(undefined,'personal'),
        getAiWorkspace({id:session.get('id')?.value,token:session.get('access_token')?.value})])
    if (!data) return <DashboardPage>Sign in with your own account to continue.</DashboardPage>
    const tasks = [
        {title:'Connect a repository',href:'/repositories',done:ai.repositories.length>0 || data.items.some(r=>r.kind==='Repository')},
        {title:'Open a coding workspace',href:'/s',done:data.items.some(r=>r.kind==='Workspace'),unknown:!data.sharesAvailable},
        {title:'Deploy your app',href:'/deployments',done:ai.deployments.some(d=>d.status==='running'),unknown:ai.authStatus!=='ready'},
        {title:'Monitor your site',href:'/automation/health?setup=web',done:checks.automations.some(j=>
            j.status==='active' && j.actionType==='agent_prompt' && j.monitoringType==='fetch'),unknown:Boolean(checks.error)},
        {title:'Start an AI conversation',href:'/ai',done:ai.conversations.some(c=>!c.archivedAt),unknown:ai.authStatus!=='ready'},
    ]
    const completed = tasks.filter(t=>t.done).length
    const next = tasks.find(t=>!t.done && !t.unknown)
    return <DashboardPage><section className='mx-auto max-w-3xl px-4 py-10'>
        <h1 className='text-3xl font-bold tracking-tight'>Set up workspace</h1>
        <p className='mt-5 text-sm text-ui-muted'>{completed} of {tasks.length} complete</p>
        <progress aria-label='Setup progress' value={completed} max={tasks.length} className='mt-2 mb-6 h-1 w-full accent-ui-danger'/>
        {tasks.map(t=>{
            const Icon = t.done ? Check : Circle
            return <Link key={t.title} href={t.href} className='flex items-center gap-3 border-b border-ui-border py-4 text-sm'>
                <Icon size={16} className={t.done?'text-ui-text':'text-ui-muted'}/>
                <span className='flex-1'>{t.title}</span>
                <span className='text-xs text-ui-muted'>{t===next?'Up next':t.unknown && !t.done?'Status unavailable':''}</span>
                <ArrowUpRight size={15}/>
            </Link>
        })}
        <Link className='mt-7 inline-block text-sm text-ui-muted' href='/getting-started'>Explore other guides ↗</Link>
    </section></DashboardPage>
}
