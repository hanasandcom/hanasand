import { test, expect } from 'bun:test'
import { matchesLoadSample } from '../../src/utils/cliLoadTest.ts'

test('only the release GPUs within the bounded test interval are exempt', () => {
    const start = Date.now()
    const window = {start,end:start+60_000,devices:['gpu0']}
    const check = (ms:number, other=1, marker=window) => matchesLoadSample({host:{
        sampledAt:new Date(start+ms).toISOString(),
        gpus:[{id:'gpu0',usedPercent:100},{id:'gpu1',usedPercent:other}]
    }},80,marker,start+70_000)
    expect(check(1000)).toBe(true)
    expect(check(-1)).toBe(false)
    expect(check(60_001)).toBe(false)
    expect(check(3000,95)).toBe(false)
    expect(check(3000,1,{...window,end:start+60_001})).toBe(false)
    expect(check(3000,1,{...window,end:start+2000})).toBe(false)
})
