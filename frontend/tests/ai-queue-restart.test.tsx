import {expect,test} from 'bun:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {ChatComposer} from '../src/components/ai/chat/chatComposer'
const composerProps = {
    value: '', blockedReason: null, modelAvailable: true, awaitingResponse: false, readOnly: false,
    provider: 'hanasand' as const, canUseChatGPT: false, isAuthenticated: true, promptPriority: 'now',
    promptFiles: null, queuedPrompts: [], promptBusy: false, promptError: '', onProviderChange: () => {},
    onPromptPriorityChange: () => {}, onPromptFilesChange: () => {}, onRefreshPrompts: () => {},
    onChange: () => {}, onSend: () => {},
    onMoveQueuedPrompt: () => {}, onEditQueuedPrompt: () => {}, onDeleteQueuedPrompt: () => {},
    onSendQueuedPromptNext: () => {},
}
function renderComposer(overrides: Partial<Parameters<typeof ChatComposer>[0]> = {}) {
    return renderToStaticMarkup(<ChatComposer {...composerProps} {...overrides} />)
}
test('messages can be queued during a disconnect or model restart', () => {
    const html = renderComposer({value:'hei',modelAvailable:false})
    expect(html).toContain('aria-label="Queue message"')
    expect(html).not.toMatch(/aria-label="Queue message"[^>]* disabled=""/)
    expect(renderComposer({value:'hei',modelAvailable:false,readOnly:true})).toMatch(/aria-label="Send"[^>]* disabled=""/)
})

test('thirty overlapping submissions retain their order and distinct IDs', async () => {
    const { enqueuePrompt } = await import('../src/components/ai/workbench/usePromptQueueActions')
    type Queue = Record<string, import('../src/components/ai/workbench/promptQueue').QueuedPrompt[]>
    let saved: Queue = {}
    const updates: Array<(queue: Queue) => Queue> = []
    const state = { setComposer() {}, queuedPromptsByConversation: saved,
        setQueuedPromptsByConversation: (update: typeof updates[number]) => updates.push(update),
    } as unknown as Parameters<typeof enqueuePrompt>[0]
    const prompts = Array.from({length: 30}, (_, i) => 'Instruction ' + i)
    for (const prompt of prompts) enqueuePrompt(state, { id: 'thread' } as AIConversation, prompt, null)
    for (const update of updates) saved = update(saved)
    const restored = structuredClone(saved.thread)
    expect(restored.map(item => item.prompt)).toEqual(prompts)
    expect(new Set(restored.map(item => item.id)).size).toBe(30)
})

test('30 send-next requests preserve the active turn and every queued instruction', async () => {
    const { prioritizePrompt, hasPendingWork } = await import('../src/components/ai/workbench/usePromptQueueActions')
    const active = { messages: [{ role: 'assistant', pending: true }] } as AIConversation
    const items = Array.from({length: 30}, (_, i) => ({id: String(i), prompt: String(i), files: []}))
    let queue = items
    for (const item of items) {
        queue = prioritizePrompt(queue, item.id)
        expect(queue[0]).toEqual(item)
        expect(hasPendingWork(active)).toBe(true)
    }
    active.messages[0].pending = false
    expect(hasPendingWork(active)).toBe(false)
    expect(queue).toEqual([...items].reverse())
})

test('repeated queue drains claim a queued message only once', async () => {
    const { claimQueuedPrompt } = await import('../src/components/ai/workbench/usePromptQueueActions')
    const claims = new Set<string>()
    expect(claimQueuedPrompt(claims, 'same-message')).toBe(true)
    expect(claimQueuedPrompt(claims, 'same-message')).toBe(false)
    claims.delete('same-message')
    expect(claimQueuedPrompt(claims, 'same-message')).toBe(true)
})

test('a failed durable write leaves the input in place, while a successful write preserves both IDs',async()=>{
    const {enqueuePrompt}=await import('../src/components/ai/workbench/usePromptQueueActions')
    let clear=0
    let stored=false
    type Queue=Record<string,import('../src/components/ai/workbench/promptQueue').QueuedPrompt[]>
    let rows: Queue={}
    const state={isAuthenticated:true,setComposer:()=>clear++,setQueuedPromptsByConversation:async (update: (q: Queue) => Queue)=>{
        if(stored)rows=update(rows)
        return stored
    }} as unknown as Parameters<typeof enqueuePrompt>[0]
    const chat={id:'chat'} as AIConversation
    await enqueuePrompt(state,chat,'message',null)
    expect(clear).toBe(0)
    stored=true
    await enqueuePrompt(state,chat,'message',[new File(['data'],'notes.txt')])
    expect(clear).toBe(1)
    expect(rows.chat[0].answerId).toBeTruthy()
    expect(rows.chat[0].answerId).not.toBe(rows.chat[0].id)
    expect(await rows.chat[0].files[0].text()).toBe('data')
})
