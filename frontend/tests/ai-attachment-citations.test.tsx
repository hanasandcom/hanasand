import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { attachmentReferenceUrl, parseAttachmentReference } from '../src/components/ai/chat/attachmentCitation'
import { MarkdownBlock } from '../src/components/ai/chat/chatMarkdown'
import { fileContext } from '../src/components/ai/workbench/fileContext'
import { strToU8, zipSync } from 'fflate'
import { previousAttachmentRecords } from '../src/components/ai/workbench/previousAttachments'

test('attachment citations preserve PDF page, audio time, and ZIP paths', () => {
    const reference = { id: 'f-123', page: 7, time: 14.5, path: 'reports/final.txt' }
    expect(parseAttachmentReference(attachmentReferenceUrl(reference))).toEqual(reference)
})

test('assistant attachment citations render as inline preview actions', () => {
    const html = renderToStaticMarkup(createElement(MarkdownBlock, {
        content: '[page 7](hanasand-attachment:/f-123?page=7)', assistant: true,
        onAttachmentReference: () => {},
    }))
    expect(html).toContain('<button')
    expect(html).toContain('page 7')
})

test('attachment context gives ZIP members the parent ID and a clickable member path', async () => {
    const zip = zipSync({ 'reports/final.txt': strToU8('The final reading is 42.') })
    const file = new File([zip.slice().buffer], 'evidence.zip')
    Object.defineProperty(file, 'attachmentId', { value: 'zip-123' })
    const context = await fileContext([file], [], 'What is the final reading?')
    expect(context).toContain('"id":"zip-123"')
    expect(context).toContain('"path":"reports/final.txt"')
})

test('agent follow-ups recover only attachments from their own thread after refresh', () => {
    const message = (thread: string | undefined, id: string): AIConversationMessage => ({
        id, role: 'user', content: 'Inspect this file', createdAt: '',
        metadata: { ...(thread ? { agentThread: thread } : {}), files: [{ id, name: `${id}.pdf`, type: 'application/pdf', size: 12 }] },
    })
    const history = [message(undefined, 'parent-file'), message('agent-one', 'one-file'), message('agent-two', 'two-file')]
    expect(previousAttachmentRecords(history, 'agent-one').map(file => file.id)).toEqual(['one-file'])
    expect(previousAttachmentRecords(history, 'agent-two').map(file => file.id)).toEqual(['two-file'])
    expect(previousAttachmentRecords(history).map(file => file.id)).toEqual(['parent-file'])
})
