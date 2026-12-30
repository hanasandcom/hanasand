import { Camera, FileCode2, ShieldCheck, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import type { AutomationPayload, AutomationRunArtifact } from '@/utils/automations/client'
import { automationInputClass } from './automationDraft'
import AutomationField from './automationField'
import { workflowDraft } from './workflows'

type Props = { draft: AutomationPayload, onChange: (draft: AutomationPayload) => void, error?: string }

export function chooseMonitor(draft: AutomationPayload, type: AutomationPayload['monitoringType']) {
    const next = {...draft, monitoringType:type, browserTarget:undefined}
    if(type==='push') return {...next,targetUrl:'', timeoutSeconds:180, retryCount:0, intervalMinutes:1,
        scheduleKind:'interval' as const, expectedDown:false, upsideDown:false}
    if(draft.monitoringType==='push') next.targetUrl=''
    if(type==='browser'||type==='changes'){
        const flow=workflowDraft(type==='browser'?'browser':'sandbox')
        const defaults=[workflowDraft(),workflowDraft('sandbox'),workflowDraft('browser'),workflowDraft('deploy')]
        if(defaults.some(d=>d.prompt===draft.prompt))next.prompt=flow.prompt
        if(defaults.some(d=>d.name===draft.name))next.name=flow.name
        if(type==='browser')return {...next,intervalMinutes:Math.max(60,draft.intervalMinutes||60),notifyWarnings:true,
            timeoutSeconds:flow.timeoutSeconds,retryCount:0,expectedDown:false,upsideDown:false,userAgent:'',followRedirects:true}
        return {...next,timeoutSeconds:flow.timeoutSeconds}
    }
    return {...next,timeoutSeconds:5}
}

export function BrowserMonitor({draft,onChange,error}: Props){
    if(draft.monitoringType==='push'){
        const enabled=draft.browserTarget!=null&&draft.browserTarget!==''
        return <div className='grid gap-2'>
            <label className='flex items-center gap-2 text-sm text-ui-text'>
                <Camera size={16} aria-hidden/>Run Sandbox when an incident opens
                <input type='checkbox' checked={enabled} className='ml-auto' onChange={e=>onChange({...draft,browserTarget:e.target.checked?'https://':''})}/>
            </label>
            {enabled && <AutomationField label='Public HTTPS homepage' error={error}>
                <input type='url' required className={automationInputClass} value={draft.browserTarget||''}
                    placeholder='https://example.org' onChange={e=>onChange({...draft,browserTarget:e.target.value||'https://'})}/>
            </AutomationField>}
            {enabled && <Disclosure/>}
        </div>
    }
    const active=draft.monitoringType==='browser'
    if(!active && draft.monitoringType!=='changes')return null
    return <div className='grid gap-2'>
        <div className='flex flex-wrap gap-1 text-sm'>
            {(['changes','browser'] as const).map(type=>{
                const Icon=type==='browser'?Camera:FileCode2
                return <button type='button' key={type} aria-pressed={draft.monitoringType===type}
                    onClick={()=>{if(type!==draft.monitoringType)onChange(chooseMonitor(draft,type))}}
                    className='flex items-center gap-2 rounded-lg px-3 py-2 text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>
                    <Icon size={15} aria-hidden/>{type==='browser'?'Visual & reputation':'Source'}
                </button>
            })}
        </div>
        {active && <Disclosure/>}
    </div>
}

function Disclosure(){
    return <span className='text-xs text-ui-muted'>Sandbox captures the homepage and checks its reputation with external providers.</span>
}

export function BrowserArtifacts({items}: {items?: AutomationRunArtifact[]|null}){
    return items?.map((item,i)=>{
        if(item.type==='link' && item.label==='Sandbox report' && item.href && /^\/sandbox\/[a-z0-9-]+(?:\?run=[a-z0-9-]+)?$/i.test(item.href)){
            return <Link key={i} prefetch={false} href={item.href} className='mt-2 flex w-fit items-center gap-2 text-xs text-ui-primary'><ExternalLink size={14}/>Sandbox report</Link>
        }
        if(item.type!=='log'||!item.text||!['Visual change','Reputation'].includes(item.label))return null
        const Icon=item.label==='Reputation'?ShieldCheck:Camera
        return <div key={i} className='mt-2 flex items-start gap-2 break-all text-xs text-ui-muted'><Icon size={14} className='shrink-0' aria-label={item.label}/>{item.text}</div>
    })
}
