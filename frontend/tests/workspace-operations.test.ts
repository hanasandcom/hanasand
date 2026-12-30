import {expect, test} from 'bun:test'
import {correlateFindings} from '../src/app/dashboard/findings/correlations'
import {moveWidget, readLayout} from '../src/app/dashboard/overview/boardLayout'

test('match counts deduplicate evidence and keep organizations separate',()=>{
    const row = {actor:'Group',company:'Company',matchedTerm:{value:'domain'},id:'a',organizationId:'one',evidence:[{id:'1'}]}
    const groups = correlateFindings([row,{...row,id:'b',actor:'group'},{...row,organizationId:'two'}] as Parameters<typeof correlateFindings>[0])
    expect(groups.length).toBe(2)
    expect(groups[0].ids.size).toBe(2)
    expect(groups[0].captures.size).toBe(1)
})
test('widget preferences preserve new widgets and reject corrupt keys',()=>{
    const layout = readLayout('{"order":["security","bad","security"]}')
    expect(layout.order).toHaveLength(6)
    expect(moveWidget(layout,'usage','security').order[0]).toBe('usage')
    expect(readLayout('{')).toEqual(readLayout(null))
})
