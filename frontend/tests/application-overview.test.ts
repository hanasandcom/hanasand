import {test,expect} from 'bun:test'
import {addresses,metric,serviceState} from '../src/app/dashboard/applications/overviewModel'

test('overview links only use validated service URLs, deduplicating multiple domain mappings',()=>{
    const domains=['shop.example.org','shop.example.org','evil.tld/path','user@evil.tld'].map(domain=>({
        domain,site:'shop.hanasand.com',port:3001,
    }))
    expect(addresses({domains,incidents:[],probe:null,release:null})).toEqual(['shop.example.org','shop.hanasand.com'])
    expect(addresses(undefined,'https://localhost')).toEqual([])
})
test('partial and unhealthy containers are distinct and missing measurements stay blank',()=>{
    const row={role:'worker' as const,running:1,total:2,cpu:null,memory:0,restarts:0,unhealthy:0}
    expect(serviceState(row)).toBe('Partial')
    expect(serviceState({...row,unhealthy:1})).toBe('Unhealthy')
    expect(metric(row.cpu,'%')).toBe('—')
    expect(metric(row.memory,' MiB')).toBe('0 MiB')
})
