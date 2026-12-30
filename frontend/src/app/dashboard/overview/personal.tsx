import { cookies } from 'next/headers'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { inventory } from '../resources/inventory'
import type { OverviewState } from './loadOverview'
import Board from './board'

type Props = { overview: Promise<OverviewState>, openCases: Promise<number | null> }

export default async function Personal({overview, openCases}: Props) {
    const data = await inventory()
    if (!data) return null
    const session = await cookies()
    const id = session.get('id')?.value
    const organization = await activeOrganizationId()
    const machines = data.items.filter(r=>r.kind==='VM'||r.kind==='Container')
    const work = data.items.filter(r=>r.kind==='Workspace'||r.kind==='Repository').slice(0,3)
    const scope = JSON.stringify([id,organization])
    const updated = Date.now()
    const activity = Promise.all([overview, openCases, getAiWorkspace({id,token:session.get('access_token')?.value})])
        .then(([state,cases,ai])=>{
            const alerts = state.status==='ready' ? state.snapshot.alerts.filter(a=>
                !['closed','resolved','false_positive','suppressed'].includes(a.reviewState.toLowerCase())) : null
            const deployments = ai.authStatus==='ready' ? ai.deployments.map(({id,serviceName,status,updatedAt})=>
                ({id,serviceName,status,updatedAt})).sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)) : null
            const today = deployments?.filter(d=>Date.parse(d.updatedAt)>=updated-86400000)
            return {cases, alerts:alerts?.length ?? null, deployments:deployments?.slice(0,3) ?? null,
                recent:today?.length ?? null, failed:today?.filter(d=>['failed','blocked'].includes(d.status)).length ?? null,
                urgent:alerts?.filter(a=>a.severity==='critical'||a.severity==='high').length ?? null}
        }).catch(()=>({cases:null,alerts:null,urgent:null,deployments:null,recent:null,failed:null}))
    return <Board key={scope} scope={scope} work={work} sharesAvailable={data.sharesAvailable}
        updated={updated} machines={data.machinesAvailable ? {
            items:machines.slice(0,3), total:machines.length, running:machines.filter(r=>r.status==='running').length,
        } : null} activity={activity}/>
}
