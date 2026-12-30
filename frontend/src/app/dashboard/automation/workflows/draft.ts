import { workflowDraft } from '../workflows'
import { newAutomationDraft } from '../automationDraft'
import type { AutomationPayload } from '@/utils/automations/client'

export function parseDraft(content: string, id: string): AutomationPayload | null {
    try {
        const value = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))
        if (value.id!==id || !['web','sandbox','logs','deploy','schedule'].includes(value.type)) return null
        const base = value.type==='schedule'?newAutomationDraft('cron'):workflowDraft(value.type)
        if (typeof value.name!=='string' || typeof value.description!=='string') return null
        if (!Number.isInteger(value.minutes) || value.minutes<1 || value.minutes>43200) return null
        // Never import recipients, authorization, network targets or executable actions from model output.
        return {...base, name:value.name.trim().slice(0,80),prompt:value.description.trim().slice(0,400),
            targetUrl:'',intervalMinutes:value.type==='deploy'?1:value.minutes,status:'paused'}
    } catch { return null }
}

export function promptForDraft(text: string,id: string) {
    return [
        'Draft a Hanasand automation. Do not execute anything or use tools. Return only a JSON object.',
        'Choose type web for uptime, sandbox for website changes, logs for error thresholds, deploy for external events, schedule for reminders.',
        'Use a short name, description, interval in whole minutes (1–43200) and the exact id in this example.',
        JSON.stringify({id,type:'web',name:'Check store',description:'Monitor availability',minutes:5}),
        'The user will supply any URL and delivery destination during review. Request follows.',
        text,
    ].join('\n')
}
