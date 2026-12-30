import Start from '../../purchase/start'
import { goals } from '../../purchase/goals'
import Link from 'next/link'
import { Check, ArrowUpRight, Circle } from 'lucide-react'
import { DashboardPage } from 'hanasand/dashboard'
import { inventory } from '../resources/inventory'
import { loadAutomations } from '@/utils/automations/server'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { cookies } from 'next/headers'

export const metadata = {title:'Set up workspace'}

export default async function Setup({ searchParams }: { searchParams: Promise<{ goal?: string }> }) {
    const selected = (await searchParams).goal
    const goal = goals.find(item => item.id === selected)
    const session = await cookies()
    const [data,checks,ai] = await Promise.all([inventory(),loadAutomations(undefined,'personal'),
        getAiWorkspace({id:session.get('id')?.value,token:session.get('access_token')?.value})])
    if (!data) return <DashboardPage>Sign in with your own account to continue.</DashboardPage>
    const tasks = [
        {title:'Connect a repository',href:'/repositories',done:ai.repositories.length>0 || data.items.some(r=>r.kind==='Repository')},
        {title:'Open a coding workspace',href:'/s',done:data.items.some(r=>r.kind==='Workspace'),unknown:!data.sharesAvailable},
        {title:'Deploy app',href:data.organization ? '/deployments' : '/applications?new=1',
            done:ai.deployments.some(d=>d.status==='running'), unknown:ai.authStatus!=='ready'},
        {title:'Monitor your site',href:'/automation/health?setup=web',done:checks.automations.some(j=>
            j.status==='active' && j.actionType==='agent_prompt' && j.monitoringType==='fetch'),unknown:Boolean(checks.error)},
        {title:'Start an AI conversation',href:'/ai',done:ai.conversations.some(c=>!c.archivedAt),unknown:ai.authStatus!=='ready'},
    ]
    const steps = goal ? (goal.id === 'monitor' ? [tasks[3]] : [tasks[0], tasks[2], tasks[3]]) : tasks
    const completed = steps.filter(t=>t.done).length
    const next = steps.find(t=>!t.done && !t.unknown)
    return <DashboardPage><section className='mx-auto w-full min-w-0 max-w-2xl px-1 py-6 wrap-anywhere sm:px-4'>
        {goal ? <Start key={goal.id} goalId={goal.id} organization={data.organization}/>
            : <h1 className='text-3xl font-bold tracking-tight'>Set up workspace</h1>}
        <p className='mt-5 text-xs text-ui-muted'>{completed} of {steps.length} complete</p>
        <progress aria-label='Setup progress' value={completed} max={steps.length}
            className='my-3 h-1 w-full appearance-none overflow-hidden rounded-full border-0 bg-ui-raised
            [&::-webkit-progress-bar]:bg-ui-raised [&::-webkit-progress-value]:bg-ui-primary [&::-moz-progress-bar]:bg-ui-primary'/>
        {steps.map(t=>{
            const Icon = t.done ? Check : Circle
            return <Link key={t.title} href={t.href} className='flex items-center gap-2 py-2.5 text-sm hover:text-ui-primary'>
                <Icon size={16} className={t.done ? 'text-ui-primary' : 'text-ui-muted'}/>
                <span className='min-w-0 flex-1'>{t.title}</span>
                <span className='max-w-[38%] text-right text-xs text-ui-muted'>
                    {t===next?'Up next':t.unknown && !t.done?'Status unavailable':''}</span>
                <ArrowUpRight size={15} className='text-ui-muted'/>
            </Link>
        })}
        <Link className='mt-7 inline-flex items-center gap-2 text-sm text-ui-muted' href='/getting-started'>
            Explore other guides <ArrowUpRight size={15}/></Link>
    </section></DashboardPage>
}
