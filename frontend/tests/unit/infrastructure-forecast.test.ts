import { expect, test } from 'bun:test'
import { forecast } from '../../src/app/dashboard/infrastructure/forecast'
import { readTemplate, templateLink } from '../../src/app/dashboard/infrastructure/machineTemplate'
const now = Date.UTC(2026, 11, 20)
const samples = Array.from({ length: 13 }, (_,i) => ({
    name:'example', power_state:'on', created_at:new Date(now-(12-i)*300000).toISOString(),
    ram_used_mb:100+i*5, ram_total_mb:200, cpu_usage_percent:30, cpu_cores:2, disk_used_mb:20, disk_total_mb:200,
} as VMMetrics))
test('forecast requires fresh, continuous observations with stable capacity', ()=>{
    const plan = forecast(samples,'example',now)
    expect(plan?.cpu).toBe(30)
    expect(plan?.disk).toBe(10)
    expect(plan?.memory).toBe(100)
    expect(forecast(samples,'other',now)).toBeNull()
    expect(forecast(samples,'example',now+3600000)).toBeNull()
    expect(forecast([...samples,{...samples[0]}],'example',now)).toEqual(plan)
    expect(forecast(samples.map((s,i)=>i===5?{...s,cpu_cores:1}:s),'example',now)).toBeNull()
})
test('template roundtrip carries only supported software and bounded resources', ()=>{
    const size = { cpu:'2',memory:'4',disk:'32' }
    const json = decodeURIComponent(templateLink('app',size).split(',')[1])
    expect(readTemplate(json)).toEqual({stack:'app',size})
    expect(()=>readTemplate(json.replace('app','constructor'))).toThrow()
    expect(()=>readTemplate(json.replace('32','9999'))).toThrow()
})
