import { expect, test } from 'bun:test'
import { incidentTimelines } from '../src/app/ti/components/incident-reports'
import type { TiSearchResponse } from '../src/utils/ti/search'

const claim = { date:'2026-05-10', victimName:'Acme', url:'https://news.example/a', title:'Files were stolen', impact:'Volume: 7 GB' }
const response = { ...claim, date:'2026-05-12', url:'https://acme.example/b', impact:'', title:'Acme stated that no files were stolen' }
const feed = { queryKind:'actor', query:'example', recentActivity:[claim,claim] } as unknown as TiSearchResponse

test('a later statement adds a dated disagreement without dropping the first account', () => {
    expect(incidentTimelines(feed)[0].question).toBe('Which files were taken?')
    const [report] = incidentTimelines({...feed,recentActivity:[...feed.recentActivity,{...feed.recentActivity[0],...response}]})
    expect(report.conflict).toBe(true)
    expect(report.entries.map(item => item.host)).toEqual(['acme.example','news.example'])
})
test('separates distant dates and drops unsafe links', () => {
    const row = feed.recentActivity[0]
    const recentActivity = [row,{...row,...response,date:'2025-01-01'},{...row,url:'javascript:void(0)'}]
    expect(incidentTimelines({...feed,recentActivity}).map(report => report.entries.length)).toEqual([1,1])
})

import { activityDate } from '../src/app/ti/publicResultProjection'

test('old filtered timestamps retain the calendar day and valid timestamps retain seconds', () => {
    expect(activityDate('2026-02-06T09:45:[phone redacted]+00:00')).toBe('2026-02-06')
    expect(activityDate('2026-02-06T09:45:00Z')).toBe('2026-02-06T09:45:00Z')
})

import { feedVictim } from '../src/app/ti/publicResultProjection'

test('groups named feed citations without exposing restricted links', () => {
    const rows = ['Vertex post_title: Vertex, discovered: 2026-12-29','Vertex N/A'].map((label,index) => ({
        ...feed.recentActivity[0], victimName:feedVictim(label), url:undefined, impact:undefined, title:'Vertex', sourceIds:[String(index)]
    }))
    const sources = ['First feed','Second feed'].map((name,index) => ({name,id:String(index),type:'feed'}))
    const [report] = incidentTimelines({...feed,recentActivity:rows,sources})
    expect(report.name).toBe('Vertex')
    expect(report.entries.map(item => item.host)).toEqual(['First feed','Second feed'])
})
