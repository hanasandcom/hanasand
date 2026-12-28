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
