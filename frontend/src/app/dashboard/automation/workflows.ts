import { defaultAutomationDraft } from './automationDraft'
import type { AutomationPayload, JsonRule } from '@/utils/automations/client'

export const workflows = [
    {key:'web',name:'Check website uptime',description:'Check every five minutes and flag slow responses.'},
    {key:'deploy',name:'Watch deployment events',description:'Receive status events from your deployment pipeline.'},
    {key:'logs',name:'Watch error volume',description:'Check a JSON metrics endpoint for a spike in errors.'},
] as const
export type Workflow = typeof workflows[number]['key']
export function workflowDraft(key?: string): AutomationPayload {
    const draft = defaultAutomationDraft()
    const flow = workflows.find(item=>item.key===key)
    if (!flow) return {...draft,timezone:'UTC'}
    const base = {...draft,name:flow.name,prompt:flow.description,intervalMinutes:5}
    if (key==='deploy') return {...base,monitoringType:'push',targetUrl:'deploy.production',
        timeoutSeconds:3600,retryCount:0,intervalMinutes:1}
    if (key==='logs') {
        const jsonRule: JsonRule = {path:'errors',operator:'gt',value:10,aggregate:'max'}
        return {...base,monitoringType:'json',jsonRule}
    }
    return {...base,notifyWarnings:true}
}
