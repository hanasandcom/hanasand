import { expect, test } from 'bun:test'
import { domainName, verifyDomain } from '../../src/utils/vms/domainProof.ts'
import type { Resolver } from 'node:dns/promises'

test('custom names cannot take over platform services or interpret URLs', () => {
    for (const name of ['login.hanasand.com','PENGEFLYT.com.','api.pengeflyt.com','127.0.0.1','localhost','demo.local',
        'a..org','-test.org','user@x.org','https://a.org/path','a.org:8443','*.example.org']) expect(domainName(name)).toBe('')
    expect(domainName('Blog.Example.org.')).toBe('blog.example.org')
})

test('only verified TXT and exclusive gateway routing permit activation', async () => {
    const dns = (txt: string, ipv4: string[], ipv6: string[] = []) => ({
        resolveTxt: async () => [[txt, 'proof']],
        resolve4: async (name: string) => name==='applications-gateway.hanasand.com' ? ['192.0.2.1'] : ipv4,
        resolve6: async (name: string) => name==='applications-gateway.hanasand.com' ? ['2001:db8::1'] : ipv6,
    }) as unknown as Resolver
    const check = (resolver: Resolver) => verifyDomain('blog.example.org','unique-proof',resolver)
    const ipv4Only = dns('unique-',['192.0.2.1'])
    ipv4Only.resolve6 = async () => { throw Object.assign(Error(), {code:'ENOTFOUND'}) }
    expect(await check(ipv4Only)).toBe('verified')
    expect(await check(dns('other-',['192.0.2.1']))).toBe('ownership')
    expect(await check(dns('unique-',['192.0.2.1','192.0.2.2']))).toBe('address')
    expect(await check(dns('unique-',['192.0.2.1'],['::1']))).toBe('address')
    expect(await check(dns('unique-',['192.0.2.1'],['2001:db8::1']))).toBe('verified')
    expect(await check(dns('unique-',['192.0.2.1']))).toBe('verified')
})
