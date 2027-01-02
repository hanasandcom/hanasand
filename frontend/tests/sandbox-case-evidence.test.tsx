import {expect,test} from 'bun:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {evidenceRows,sandboxEvidence} from '../src/app/dashboard/cases/sandboxEvidence'
import {SandboxCaseEvidence} from '../src/app/dashboard/cases/SandboxCaseEvidence'

test('case handoffs accept only indicators and integer counters',()=>{
    const query=new URLSearchParams('source=sandbox&investigate=VG.no&downloads=0&requests=42&screenshots=-1&token=private')
    expect(sandboxEvidence(query)?.summary).toBe('Sandbox · vg.no · 42 requests · 0 downloads')
    for(const value of ['https://example.com/private','abc@vg.no','127.999.9.1','example.org?token=private']){
        query.set('investigate',value)
        expect(sandboxEvidence(query)).toBeUndefined()
    }
    for(const value of ['1.1.1.1','2001:db8::1','f'.repeat(64)]){
        query.set('investigate',value)
        expect(sandboxEvidence(query)?.subject).toBe(value)
    }
})

test('case report exports validated fields and selected hashes only',()=>{
    const notes=['Sandbox · vg.no · 3 requests · private\nprivate','Sandbox · vg.no · 3 requests','Sandbox · foo.bar/private','private']
    expect(evidenceRows(notes)).toEqual(['Sandbox · vg.no · 3 requests'])
    const html=renderToStaticMarkup(<SandboxCaseEvidence notes={notes} sources={['private','a'.repeat(64)]}/>)
    expect(html).toContain('/sandbox?domain=vg.no')
    expect(html).toContain('a'.repeat(64))
    expect(html).not.toContain('private')
    expect(renderToStaticMarkup(<SandboxCaseEvidence notes={['unrelated']}/>)).toBe('')
})

test('campaign notes only include validated public domains and known evidence labels',()=>{
    const q=new URLSearchParams('source=sandbox&investigate=first.net&peer=second.net&signal=file&observed=2026-01-02')
    const note=sandboxEvidence(q)?.summary
    expect(note).toBe('Sandbox · first.net\nSandbox · second.net\nSame flagged download · 2026-01-02')
    q.set('peer','https://private.example.org/?key=secret')
    expect(sandboxEvidence(q)?.summary).toBe('Sandbox · first.net')
})
