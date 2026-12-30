import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Usage, { type UsageData } from '../src/app/dashboard/subscription/usage'
import { reminder, weekly } from '../src/app/dashboard/subscription/weekly'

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
    data.quotas[0].used=79
    expect(render()).not.toContain('Compare plans for more AI tokens')
})
