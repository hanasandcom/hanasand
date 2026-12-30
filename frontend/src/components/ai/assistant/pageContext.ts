const topics: Record<string,[string,string]> = {
    deployments:['Deployment','Propose a unified diff and regression test for this deployment. Report missing evidence. Leave the repository unchanged.'],
    logs:['Logs','Which services explain the spike? Compare error counts with the previous window.'],
    sandbox:['Sandbox','Summarize the selected run and flag unexpected redirects or third-party requests.'],
    vms:['Virtual machines','Which VM is using the most memory? Compare its allocation and host capacity.'],
    s:['Workspace','Find the tests for this workspace and explain which ones cover the current change.'],
    p:['Repository','Find the code behind the failing request and propose a regression test.'],
    ti:['Threat intelligence','Do the selected reports affect our monitored assets? Separate confirmed matches from possible ones.'],
    cases:['Cases','Build a timeline from the selected case and list the evidence still missing.'],
    subscription:['Usage','Which model or platform accounts for most of my token usage?'],
    resources:['Resources','Trace this resource to its host, repositories and deployments.'],
    automation:['Automations','Explain the last failed run and how I can safely retry it.'],
    'load-testing':['Load tests','Compare response times and failures across the last two runs.'],
    'agent-activity':['AI activity','Which tasks failed recently? Identify the first failed tool call.'],
    notifications:['Notifications','Group related alerts and identify which one needs attention first.'],
}
const aliases: Record<string,string> = {
    vm:'vms',hosts:'vms',containers:'vms',repositories:'p',projects:'p',shares:'s',workspaces:'s',
    'threat-actors':'ti',victims:'ti',findings:'ti',watchlists:'ti',
}
export function redact(text: string) {
    return text.slice(0,2000)
        .replace(/https?:\/\/[^\s]+/gi,'[URL]')
        .replace(/\b(?:authorization|api[-_]?key|access[-_]?token|token|password|secret|cookie)\b["']?\s*[:=].*/gi,'[private]')
        .replace(/\bBearer\s+\S+|[\w.+-]+@[\w.-]+|[\w-]{32,}/gi,'[private]')
        .slice(0,1200).trim()
}

export function pageTopic(path: string) {
    const [segment='',resource] = path.replace(/^\/(dashboard\/)?/,'').split('/')
    const key = Object.hasOwn(aliases,segment) ? aliases[segment] : segment
    const [label,question] = Object.hasOwn(topics,key) ? topics[key] : ['Dashboard','What needs attention across my services today?']
    const id = ['vms','s','p','cases'].includes(key) && /^[\w.-]{1,64}$/.test(resource || '') ? redact(resource) : ''
    return {key,label,question,id}
}

export function readSelection() {
    const selection = window.getSelection()
    if (!selection?.rangeCount || selection.isCollapsed) return ''
    const range = selection.getRangeAt(0)
    const main = document.querySelector('[data-route-frame] main')
    const excluded = 'input,textarea,[contenteditable],[data-private],form,[aria-hidden=true]'
    const node = range.commonAncestorContainer
    const root = node instanceof Element ? node : node.parentElement
    if (!root || !main?.contains(root) || root.closest(excluded) || range.cloneContents().querySelector(excluded)) return ''
    return redact(selection.toString())
}

export function readScope(path: string, detail='') {
    const {label,key,id} = pageTopic(path)
    const params = new URLSearchParams(location.search)
    const field = (name: string,query: string) => {
        const control = key==='logs' && document.querySelector<HTMLSelectElement>('[data-logs-toolbar] select[aria-label="'+name+'"]')
        const value = control ? control.value : params.get(query)
        return value && value!=='all' && /^[\w.-]{1,64}$/.test(value) ? redact(value) : ''
    }
    const target = detail.match(/^Slow responses on ([\w.-]{1,64}) on ([\w.-]{1,64})\. Check request latency/)
    const deployment = key==='deployments' && detail.match(/^Deployment on ([\w.-]{1,64}) on ([\w.-]{1,64})\.\n/)
    const service = (deployment && deployment[1]) || target?.[1] || field('Service','service')
    const vm = (deployment && deployment[2]) || target?.[2] || (key==='vms' ? id : '')
    const hours = Number(field('Time range','hours'))
    const windowHours = Number.isInteger(hours) && hours>0 && hours<=168 ? hours : 24
    const severity = field('Severity','severity')
    return {vm,service,windowHours,severity,
        description:[label,id || vm,service,severity,'Last '+windowHours+'h'].filter(Boolean).join(' · ')}
}

export const investigate = 'Investigate this incident using read-only checks. Align errors, deployments, CPU, memory and latency in UTC. '
    + 'Identify the affected route, point to relevant code and propose a fix and test. Distinguish evidence from hypotheses. '
    + 'List inaccessible data. Stop before any changes.'
