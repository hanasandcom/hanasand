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
    const chats = new Map<string,string>()
    const projects = new Map<string,number>()
    for (const run of runs.sort((a,b)=>(b.hour || b.day).localeCompare(a.hour || a.day))) {
        if (run.chat && !chats.has(run.chat)) chats.set(run.chat,run.title)
        if (run.project && run.project!=='No project')
            projects.set(run.project,(projects.get(run.project) || 0)+(run.runs ?? 1))
    }
    const milestone = [1000,500,250,100,50,25,10,5,1].find(n=>completed>=n)
    const top = [...projects].sort((a,b)=>b[1]-a[1])[0]
    return { days, counts, completed, tools, browser, tests, milestone, top, chats:[...chats] }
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
