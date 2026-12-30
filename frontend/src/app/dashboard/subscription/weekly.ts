import type { UsageData } from './usage'

const dayMs = 86400000
const isoDay = (date: number) => new Date(date).toISOString().slice(0,10)

export function weekly(data: UsageData, offset = 0, now = Date.now()) {
    const end = now-offset*7*dayMs
    const days = Array.from({length:7},(_,i)=>isoDay(end-(6-i)*dayMs))
    const runs = (data.runs || []).filter(row=>days.includes(row.day))
    const total = (key: string)=>data.history.filter(row=>row.key===key && days.includes(row.day))
        .reduce((n,row)=>n+Number(row.amount),0)
    const browser = total('browserRuns')
    const tests = total('newTests')
    const counts = days.map(day=>runs.filter(row=>row.day===day).reduce((n,row)=>n+(row.runs ?? 1),0))
    const completed = counts.reduce((n,count)=>n+count,0) || total('aiRuns')
    const tools = runs.reduce((n,row)=>n+Number(row.tools),0)
    const recent = new Map<string,{day: string,project?: string,platform: string}>()
    const platforms = new Map<string,number>()
    let tokens = 0
    const chats = new Map<string,string>()
    const projects = new Map<string,number>()
    for (const run of runs.sort((a,b)=>(b.hour || b.day).localeCompare(a.hour || a.day))) {
        const platform = ['CLI','Web','Mobile','Desktop'].includes(run.platform) ? run.platform : 'Unknown'
        const used = Number(run.input)+Number(run.output)
        tokens += used
        platforms.set(platform,(platforms.get(platform) || 0)+used)
        if (run.chat && !chats.has(run.chat) && !['.','..'].includes(run.chat)) {
            chats.set(run.chat,run.title)
            recent.set(run.chat,{day:run.day,platform,project:run.project==='No project'?undefined:run.project})
        }
        if (run.project && run.project!=='No project')
            projects.set(run.project,(projects.get(run.project) || 0)+(run.runs ?? 1))
    }
    const milestone = [1000,500,250,100,50,25,10,5,1].find(n=>completed>=n)
    const top = [...projects].sort((a,b)=>b[1]-a[1])[0]
    return { days, counts, completed, tools, browser, tests, milestone, top, chats:[...chats], recent, tokens,
        platforms:[...platforms].sort((a,b)=>b[1]-a[1]) }
}

// Calendar files stay local until the user imports them. Omit private chat titles.
export function reminder(chat?: string, now = Date.now()) {
    const stamp = (time: number)=>new Date(time).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
    const start = now+(chat ? 1 : 7)*dayMs
    const title = chat ? 'Resume your Hanasand project' : 'Review your weekly Hanasand activity'
    const path = chat ? '/ai/'+encodeURIComponent(chat) : '/subscription?view=weekly'
    const url = 'https://hanasand.com'+path
    return [
        'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hanasand//Activity//EN','BEGIN:VEVENT',
        'UID:'+crypto.randomUUID()+'@hanasand.com','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(start),
        'DTEND:'+stamp(start+15*60000),...(!chat ? ['RRULE:FREQ=WEEKLY'] : []),
        'SUMMARY:'+title,'URL:'+url,'DESCRIPTION:'+url,
        'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:'+title,'END:VALARM',
        'END:VEVENT','END:VCALENDAR','',
    ].map(line=>line.replace(/(.{73})(?=.)/g,'$1\r\n ')).join('\r\n')
}

type Report = ReturnType<typeof weekly>

// Aggregate data only. Conversation titles, IDs and repository names can contain private text.
export function weeklyPrompt(report: Report, prior?: Report) {
    const {days,completed,browser,tests,tools,tokens,platforms,top} = report
    return [
        'Summarize my week in three sentences. Suggest one specific next step using only these counts.',
        'Do not infer outcomes or time saved. Do not use tools or make changes.',
        'Recorded activity from '+days[0]+' through '+days[6]+' UTC (inclusive).',
        completed+' completed AI runs, '+tools+' tool calls, '+browser+' Sandbox runs, '+tests+' new load tests.',
        tokens+' AI tokens. '+platforms.map(([name,count])=>name+' '+count).join(', '),
        top && 'Most active named project had '+top[1]+' runs.',
        prior?.completed && 'Previous seven days had '+prior.completed+' completed AI runs.',
    ].filter(Boolean).join('\n')
}

export function nextStep(data: UsageData, report: Report, prior?: Report) {
    const budget = data.checkoutLimit
    if (data.spend && !data.spend.unknown && budget!=null && budget>0 &&
        data.spend.recurring+data.spend.pending >= budget*0.9)
        return {href:'/subscription',text:'Recurring and pending costs reach at least 90% of your spending limit. Review checkouts'}
    const meter = data.quotas.find(m=>m.key==='aiTokens')
    if (meter?.limit && meter.limit>0 && meter.used!=null && meter.used>=0.8*meter.limit)
        return {href:'/subscription?view=analytics',text:'At least 80% of your current token pool is used. Check which models use the most'}
    if (prior?.tokens && report.tokens>prior.tokens*1.25)
        return {href:'/subscription?view=analytics',text:'Recorded tokens rose over 25% from the prior week. Compare conversations'}
    if (report.tests)
        return {href:'/load-testing',text:'Open your new load tests to check latency and errors'}
    return null
}
