import {expect,test} from 'bun:test'
import {sandboxTarget,sandboxInstructions} from '../src/components/ai/workbench/sandboxRequest'

test('routes explicit Sandbox checks into isolated browser calls',()=>{
    for(const p of ['Run Sandbox on https://example.org/', 'inspect example.org in sandbox','Kjør Sandbox på EXAMPLE.org']){
        expect(sandboxTarget(p)).toBe('https://example.org/')
    }
    expect(sandboxInstructions('https://example.org/')).toContain('"name":"browser_task"')
})

test('does not auto-route secrets, quoted requests or private hosts',()=>{
    for(const p of ['Run Sandbox on https://admin@example.org','Run Sandbox on example.org/?token=a','Run Sandbox on localhost','Run Sandbox on 127.0.0.1','Run Sandbox on my.internal','Run Sandbox on example.org and mail it','He said run sandbox on example.org','Open example.org in sandbox again']){
        expect(sandboxTarget(p)).toBe('')
    }
})

test('chat actions expose a lookup, recent reports and a host-only handoff',async()=>{
    const {createElement}=await import('react')
    const {renderToStaticMarkup}=await import('react-dom/server')
    const {SandboxActions}=await import('../src/components/ai/chat/SandboxActions')
    const html=(prompt: string)=>renderToStaticMarkup(createElement(SandboxActions,{prompt}))
    const actions=html('Run Sandbox on https://example.org/')
    expect(actions).toContain('Recent Sandbox reports')
    expect(actions).toContain('Quick lookup')
    expect(actions).toContain('/sandbox?domain=example.org')
    expect(html('Run Sandbox on https://example.org/?token=private')).toBe('')
})
