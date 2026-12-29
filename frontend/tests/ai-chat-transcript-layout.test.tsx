import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { elapsedText } from '../src/components/ai/chat/ThinkingIndicator'
import { ChatTranscript } from '../src/components/ai/chat/chatTranscript'

test('chat transcript stays within the composer content width', () => {
    const html = renderToStaticMarkup(createElement(ChatTranscript, {
        conversation: null,
        scrollRef: { current: null },
        hasReadyModel: false,
        isAuthenticated: false,
        isThinking: false,
        onEditPrompt: () => {},
        onDeletePrompt: () => {},
        onMovePrompt: () => {},
        onPreview: () => {},
    }))

    expect(html).toContain('mx-auto w-full max-w-4xl space-y-6')
})

test('elapsed time matches desktop rounding and minute and hour boundaries', () => {
    expect(elapsedText(-500)).toBe('1s')
    expect(elapsedText(59499)).toBe('59s')
    expect(elapsedText(59500)).toBe('1m 0s')
    expect(elapsedText(3599500)).toBe('1h 0m 0s')
    expect(elapsedText(7263000)).toBe('2h 1m 3s')
})

import { AgentActivity, agentTranscript } from '../src/components/ai/chat/agentActivity'

test('legacy agent replies are available only on demand', () => {
    const rows = [1,2].map(i => ({ id: `agent-${i}-end-100`, label: 'Say hi', state: 'completed' }))
    const { content, agents } = agentTranscript('Done.\n\n**Agent 1**\n\nHello\n\n**Agent 2**\n\nHi 👋', rows)
    expect(content).toBe('Done.')
    expect(agents.map(a => a.reply)).toEqual(['Hello', 'Hi 👋'])
    const html = renderToStaticMarkup(createElement(AgentActivity, { agents }))
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).not.toContain('Say hi')
    expect(html).not.toContain('Hello')
    expect(agentTranscript('Main answer', [{ ...rows[0], reply: 'Worker answer' }]).agents[0].reply).toBe('Worker answer')
})

test('live worker previews stay separate and completed answers replace them', () => {
    const rows = [1,2,3].map(i => ({id: 'agent-' + i + '-start-123', label: 'Write', state: 'running', reply: 'Draft ' + i}))
    const { agents } = agentTranscript('', rows)
    expect(agents.map(a => a.reply)).toEqual(['Draft 1','Draft 2','Draft 3'])
    const html = renderToStaticMarkup(createElement(AgentActivity, { agents, pending: true }))
    expect(html.match(/motion-safe:animate-bounce/g)?.length).toBe(9)
    expect(html).not.toContain('Draft 2')
    const end = {id: 'agent-2-end-456', label: 'Write', state: 'completed', reply: 'Finished'}
    expect(agentTranscript('', [...rows,end]).agents[1].reply).toBe('Finished')
})

import { applyToolProgress } from '../src/components/ai/workbench/toolProgressMessages'

test('interleaved agent deltas appear immediately in the right conversation', () => {
    let chat = { messages: [{ id:'a', role:'assistant', content:'', pending:true }] } as AIConversation
    for (const [id, text] of [[1,'First'],[2,'Second'],[1,' sentence.']] as const) {
        chat = applyToolProgress(chat, {type:'prompt_tool', assistantMessageId:'a', toolState:'running',
            toolId:'agent-' + id + '-start-123', agentDelta:text } as GptSocketMessage)
        expect(agentTranscript('',chat.messages[0].metadata?.toolActivities).agents[id-1].reply).toEndWith(text)
    }
    expect(agentTranscript('',chat.messages[0].metadata?.toolActivities).agents.map(a=>a.reply)).toEqual(['First sentence.', 'Second'])
})

test('failed tool activities use their tool name instead of generic working status', () => {
    const chat = applyToolProgress({ messages: [{ id:'a', role:'assistant', content:'', pending:true }] } as AIConversation,
        { type:'prompt_tool', assistantMessageId:'a', toolId:'search-1', toolState:'error',
            toolLabel:'Searched the web for "Stavanger weather"' } as GptSocketMessage)
    const html = renderToStaticMarkup(createElement(ChatActivityResults, {
        activities: chat.messages[0].metadata?.toolActivities, onSelectSuggestion: () => {},
    }))
    expect(html).toContain('Searched the web for')
    expect(html).not.toContain('Working on your request')
})

import { ChatActivityResults } from '../src/components/ai/chat/chatActivityResults'

test('tool details keep distinct progress updates through completion without exposing agent replies', () => {
    let chat = { messages: [{ id:'a', role:'assistant', content:'', pending:true }] } as AIConversation
    for (const label of ['Checking files', 'Checking files', 'Read files']) {
        chat = applyToolProgress(chat, {type:'prompt_tool', assistantMessageId:'a', toolId:'files',
            toolState: label === 'Read files' ? 'completed' : 'running', toolProgressLabel:label } as GptSocketMessage)
        const html = renderToStaticMarkup(createElement(ChatActivityResults, {
            activities: [...chat.messages[0].metadata?.toolActivities as object[], {id:'agent-2',label:'private worker',state:'completed'}],
            pending: label !== 'Read files', onSelectSuggestion: () => {},
        }))
        expect(html).toContain('aria-expanded="false"')
        expect(html).not.toContain('private worker')
        if (label === 'Read files') {
            expect(html.match(/Checking files/g)).toHaveLength(1)
            expect(html).toContain('Read files')
        }
    }
})

import { fileContext, selectRelevantSections } from '../src/components/ai/workbench/fileContext'

test('long attachment follow-ups retain matching sections from the end of the source', () => {
    const pages = Array.from({ length: 520 }, (_, index) =>
        `Page ${index + 1} of 520: ${'Routine observation. '.repeat(10)}`)
    pages[519] = 'Page 520 of 520: The final calibration code is xylophone-731.'
    const selected = selectRelevantSections(pages.join('\n'), 'What is the xylophone calibration code?', 1200)
    expect(selected).toContain('Page 520 of 520')
    expect(selected).toContain('xylophone-731')
    expect(selected).not.toContain('Page 1 of 520')
})

test('arbitrary extensions have bounded context without treating binary data as images', async () => {
    const context = await fileContext([new File(['amber-482'], 'project.hanasand'),
        new File(['\0opaque-data'], 'voice.mp3'), new File(['%PDF-example'], 'test.pdf'),
        new File(['custom'], 'notes.myrandomfileending'), new File(['PK\0'], 'files.zip')])
    expect(context).toContain('amber-482')
    expect(context).toContain('custom')
    expect(context).toContain('files.zip')
    expect(context).not.toContain('opaque-data')
    expect(context).not.toContain('%PDF-example')
})

test('persisted command snapshots group and show exit status and cumulative tool time', () => {
    let chat = { messages: [{ id:'a', role:'assistant', content:'', pending:true }] } as AIConversation
    for (const index of [1,2,3]) {
        for (const state of ['running', index === 3 ? 'error' : 'completed']) {
            chat = applyToolProgress(chat, { type:'prompt_tool', assistantMessageId:'a', toolId:'shell-' + index,
                toolState: state, toolProgressLabel:'Inspect host', execution: { command:'echo hello', output:'line-' + index,
                    startedAt: index * 1000, endedAt: index * 1000 + 500, exitCode: index === 3 ? 2 : 0 } } as GptSocketMessage)
        }
    }
    const html = renderToStaticMarkup(createElement(ChatActivityResults, {
        activities: [{ id:'generic', label:'Running host command', state:'completed' },
            ...JSON.parse(JSON.stringify(chat.messages[0].metadata?.toolActivities))], onSelectSuggestion: () => {},
    }))
    expect(html).not.toContain('Running host command')
    for (const text of ['Ran 3 commands','line-3','Exit 2','Copy command','500 ms','1.5s']) expect(html).toContain(text)
})

test('a failed shell receipt and matching broker status count once', () => {
    const html = renderToStaticMarkup(createElement(ChatActivityResults, {
        activities: [{ id:'generic', label:'Running host command', state:'error' },
            { id:'shell-test', label:'Command failed on test', state:'error', execution:{ command:'false', exitCode:1 } }],
        onSelectSuggestion: () => {},
    }))
    expect(html).toContain('1 failed')
    expect(html).toContain('Exit 1')
    expect(html).not.toContain('Running host command')
})

import { zipSync, strToU8 } from 'fflate'
test('archives extract nested source files and respect entry budgets', async () => {
    const file = new File([zipSync({ 'folder/note.txt': strToU8('orchard'),
        'inner.zip': zipSync({ 'quantity.csv': strToU8('three') }) }).slice().buffer], 'sample.zip')
    const context = await fileContext([file])
    expect(context).toContain('orchard')
    expect(context).toContain('sample.zip/inner.zip/quantity.csv')
    expect(context).toContain('three')
    const overflow = zipSync(Object.fromEntries(Array.from({ length: 151 }, (_, i) => [i + '.txt', strToU8('overflow')])))
    expect(await fileContext([new File([overflow.slice().buffer], 'large.zip')])).not.toContain('overflow')
})

test('real PDF labels and long timestamped segments retain rare evidence within budget', () => {
    for (const marker of ['Page 97 of 97\n', '[5280s] ']) {
        const text = 'Page 1 of 97\n' + 'The log is routine. '.repeat(4000) + '\n' + marker +
            'The log is routine. '.repeat(500) + 'Quartz beacon identifier is AZ-521.'
        const selected = selectRelevantSections(text, 'What is the quartz beacon identifier?', 950)
        expect(selected.length).toBeLessThanOrEqual(950)
        expect(selected).toContain(marker.trim())
        expect(selected).toContain('AZ-521')
    }
})

test('agent follow-up sources open a viewer instead of navigating to a private protocol', async () => {
    const { AgentTurns } = await import('../src/components/ai/chat/agentFollowup')
    const html = renderToStaticMarkup(<AgentTurns onAttachmentReference={() => {}} turns={[
        { id: 'reply', role: 'assistant', createdAt: new Date(0).toISOString(), content: '[Sheet 8](hanasand-attachment:/report?page=8)' },
    ]} />)
    expect(html).toContain('<button')
    expect(html).toContain('Sheet 8')
    expect(html).not.toContain('href="hanasand-attachment:')
})

test('web activity reveals results and failures without a second elapsed timer', () => {
    const activities = [
        { id: 'search_web_1_1', label: 'Searching the web', state: 'completed', startedAt: 1, endedAt: 2001,
            webActivity: { query: 'UK papers', results: [{ title: 'Front pages', url: 'https://example.org', excerpt: 'Headlines', read: true }] } },
        { id: 'browser_task_2_2', label: 'Using browser', state: 'error', startedAt: 3000, endedAt: 4001,
            webActivity: { error: 'Browser gateway timed out (HTTP 504).' } },
    ]
    const html = renderToStaticMarkup(createElement(ChatActivityResults, { activities, onSelectSuggestion: () => {} }))
    for (const text of ['UK papers', 'Front pages', 'https://example.org/', 'Headlines', 'Page text', 'HTTP 504']) expect(html).toContain(text)
    expect(html).not.toContain('4.0s')
    expect(html.split('</button>')[0]).not.toContain('3.0s')
    expect(html.indexOf('Total')).toBeGreaterThan(html.indexOf('HTTP 504'))
    expect(html).toContain('3.0s')
    expect(html.indexOf('inert=')).toBeLessThan(html.indexOf('Total'))
})

test('completed request clock shares the tool summary row outside the disclosure button', () => {
    const noop = () => {}
    const conversation = { messages: [{ id: 'a', role: 'assistant', content: 'Answer', metadata: {
        inferenceTiming: { completedMs: 150100 },
        toolActivities: [{ id: 'search', label: 'Searching the web', state: 'completed', startedAt: 1, endedAt: 1001 }],
    } }] } as AIConversation
    const html = renderToStaticMarkup(<ChatTranscript conversation={conversation} isThinking={false}
        scrollRef={{ current: null }} suggestions={[]} onSelectSuggestion={noop} onEditPrompt={noop}
        onDeletePrompt={noop} onMovePrompt={noop} onPreview={noop} />)
    expect(html).toMatch(/1 tool call[\s\S]*?<\/button><section[^>]*><button[^>]*Request timing, 150.1s/)
    expect(html.match(/Request timing,/g)).toHaveLength(1)
})
