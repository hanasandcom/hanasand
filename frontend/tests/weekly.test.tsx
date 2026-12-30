import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Usage, { type UsageData } from '../src/app/dashboard/subscription/usage'
import { WeeklyReport } from '../src/app/dashboard/subscription/weeklyReport'
import { reminder, weekly, weeklyPrompt, nextStep } from '../src/app/dashboard/subscription/weekly'

const now = Date.parse('2026-01-03T00:00:00Z')
const run = { model:'model', platform:'CLI', input:50, output:25, tools:3, title:'Bug', project:'Bakery', chat:'abc' }
const data: UsageData = {
    quotas:[{key:'aiTokens',used:80,limit:100,remaining:20}],
    history:[{day:'2026-01-02',key:'browserRuns',amount:4},{day:'2025-12-27',key:'newTests',amount:3}],
    runs:[{...run,day:'2025-12-28',runs:5},{...run,day:'2026-01-03',runs:6},{...run,day:'2025-12-27',runs:2}],
}

test('weekly summaries respect UTC boundaries, grouping and unique conversations',()=>{
    expect(weekly(data,0,now)).toMatchObject({
        completed:11,milestone:10,tools:6,top:['Bakery',11],chats:[['abc','Bug']],browser:4,tests:0,
    })
    expect(weekly(data,1,now)).toMatchObject({completed:2,tests:3,browser:0})
    expect(weekly(data,2,now).milestone).toBeUndefined()
})

test('opt-in reminder is private and one-time, weekly review repeats',()=>{
    const event = reminder('a\r\nATTENDEE:x',now)
    expect(event).not.toContain('\r\nATTENDEE')
    expect(event).toContain('DTSTART:20260104T000000Z')
    expect(event).toContain('BEGIN:VALARM')
    expect(event).not.toContain('RRULE')
    expect(reminder(undefined,now)).toContain('RRULE:FREQ=WEEKLY')
})

test('upgrade links appear near the limit',()=>{
    const render = ()=>renderToStaticMarkup(createElement(Usage,{data,refresh(){},children:null}))
    expect(render()).toContain('Compare plans for more AI tokens')
    const low = {...data,quotas:[{...data.quotas[0],used:79}]}
    expect(renderToStaticMarkup(createElement(Usage,{data:low,refresh(){},children:null}))).not.toContain('Compare plans for more AI tokens')
})

test('reviewable AI request only includes aggregates from the chosen period',()=>{
    const report = weekly(data,0,now)
    const prompt = weeklyPrompt(report,weekly(data,1,now))
    expect(prompt).toContain('11 completed AI runs')
    expect(prompt).toContain('Previous seven days had 2 completed AI runs')
    expect(prompt).toContain('CLI 150')
    for (const field of [run.title,run.chat,run.project]) expect(prompt).not.toContain(field)
})

test('recommendations prioritize current spending and quota risks over trends',()=>{
    const report = weekly(data,0,now)
    const prior = weekly(data,1,now)
    expect(nextStep(data,report,prior)?.text).toContain('token pool')
    expect(nextStep({...data,checkoutLimit:100,spend:{recurring:85,pending:5,unknown:false}},report,prior)?.href).toBe('/subscription')
    expect(nextStep({...data,quotas:[]},report,prior)?.text).toContain('25%')
    expect(nextStep({...data,quotas:[]},report)).toBeNull()
})

test('same-account resume uses latest platform and URL-encoded private link',()=>{
    const day = new Date().toISOString().slice(0,10)
    const row = {...run,chat:'one/two',day}
    const account = {...data,runs:[
        {...row,hour:day+'T01:00:00Z'},
        {...row,hour:day+'T03:00:00Z',platform:'Mobile'},
    ]}
    const report = weekly(account)
    expect(report.recent.get(row.chat)?.platform).toBe('Mobile')
    expect(report.chats.length).toBe(1)
    const html = renderToStaticMarkup(createElement(WeeklyReport,{data:account}))
    expect(html).toContain('href="/ai/one%2Ftwo"')
    expect(html).toContain('Copy link for Bug')
    expect(html).toContain('Send to Hanasand AI')
})
