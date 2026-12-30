import { test, expect } from 'bun:test'
import { dailyName, increase, separateVolume, retentionPlan } from '../../src/utils/vms/backupPlan.ts'
import { validatePlan, visibleSnapshots } from '../../src/utils/vms/snapshotPlan.ts'

const scope = 'd'.repeat(24)
const rows = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.UTC(2026, 11, 20-i))
    return { name: dailyName(scope,date), created_at: date.toISOString() }
})
const newest = rows[0].name
test('only removes owned, scheduled, older copies after verifying newest', () => {
    const all = [...rows, { ...rows[0], name: newest.replace(scope,'other') },
        { ...rows[0], name: newest.replace('daily','manual') }]
    expect(retentionPlan(all, scope, newest, 3)).toEqual(rows.slice(3).map(row=>row.name))
    expect(()=>retentionPlan(all, scope, newest, 0)).toThrow()
    expect(()=>retentionPlan(all.slice(1), scope, newest, 1)).toThrow()
    expect(()=>retentionPlan([...all,rows[0]], scope, newest, 3)).toThrow()
})
test('daily backups can be restored and do not use manual safety slots', () => {
    const history = visibleSnapshots(rows, scope)
    expect(validatePlan({ scope, action:'restore', snapshot:newest, confirmation:'sample' },scope,'sample',history)).toBe('')
    expect(validatePlan({ scope, action:'create' },scope,'sample',history)).toBe('')
})
test('require separate backup volume on another pool', () => {
    expect(separateVolume('data','default/backups')).toBe(true)
    expect(separateVolume('data','data/backups')).toBe(false)
    expect(separateVolume('data',undefined)).toBe(false)
    expect(separateVolume(undefined,'default/backups')).toBe(false)
})
test('grow only explicit limits within provisioner limits, preserving root options', () => {
    const root = { path:'/', type:'disk', pool:'data', size:'20GiB' }
    const vm = { name:'sample', config:{'limits.memory':'2GiB'}, devices:{root} }
    expect(increase(vm,2,32)).toEqual({devices:{root:{...root,size:'32GiB'}}})
    expect(increase(vm,4,20)).toEqual({config:{'limits.memory':'4GiB'}})
    for (const [memory,disk] of [[2,20],[1,30],[4,10],[2.5,20],[129,20],[4,1025]]) {
        expect(increase(vm,memory,disk)).toBeNull()
    }
})
