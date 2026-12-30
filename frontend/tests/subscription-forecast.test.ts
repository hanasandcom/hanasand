import { test, expect } from 'bun:test'
import { comparePackage, splitUsage, warnings } from '../src/app/dashboard/subscription/forecast'
import { starter } from '../src/app/pricing/estimate'

const now = Date.parse('2026-06-16T00:00:00Z')
const ai = {key:'aiTokens',limit:20000000,used:1000000,startsAt:'2026-06-01',resetsAt:'2026-07-01'}
const plan = {...starter,ai:20}

test('recommendations use the checkout calculator and preserve non-metered capacity',()=>{
    expect(comparePackage(plan,99,[ai],now)).toMatchObject({name:'Starter',total:49,saving:50,limits:starter})
    expect(comparePackage({...plan,seats:2},300,[ai],now)?.limits.ai).toBe(10)
    expect(comparePackage(plan,99,[{...ai,used:8000000}],now)).toBeNull()
    expect(comparePackage(plan,49,[ai],now)).toBeNull()
})

test('missing, stale and insufficient evidence suppresses downsizing',()=>{
    expect(comparePackage(plan,99,[{...ai,used:null}],now)).toBeNull()
    expect(comparePackage(plan,99,[ai],Date.parse('2026-06-05'))).toBeNull()
    expect(comparePackage(plan,99,[ai],Date.parse('2026-07-05'))).toBeNull()
    expect(comparePackage(plan,99,[{...ai,limit:100000000}],now)).toBeNull()
})

test('warnings respect threshold, unavailable readings and disabled preferences',()=>{
    expect(warnings([ai],0)).toEqual([])
    expect(warnings([ai,{...ai,limit:0},{...ai,used:null}],5)).toEqual([ai])
    expect(warnings([ai],10)).toEqual([])
})

test('cost attribution preserves missing estimates and groups by selected dimension',()=>{
    const row = {member:'You',project:'App',runs:2,input:10,output:20,cost:0.01}
    const rows = [row,{...row,project:'API',cost:undefined}]
    expect(splitUsage(rows,'member')).toEqual([{name:'You',tokens:60,runs:4,cost:null}])
    expect(splitUsage(rows,'project')).toEqual([{name:'App',tokens:30,runs:2,cost:0.01},{name:'API',tokens:30,runs:2,cost:null}])
})
