import { expect, test } from 'bun:test'
import { terminalRows } from '../src/components/ai/terminalInventory'

const targets = [
    { id: 'alpha', name: 'Alpha', kind: 'VM' },
    { id: 'sandbox-a01234', name: 'Test VM', kind: 'VM' },
    { id: 'web', name: 'Web', kind: 'Container' },
    { id: 'host', name: 'Server', kind: 'Host' },
]
const messages = [
    { id: '1', content: 'Started', metadata: { projectVm: 'sandbox-a01234' } },
    { id: '2', content: 'Command', metadata: { toolActivities: [{ label: 'Running command', targets: [{ id: 'web' }] }] } },
] as unknown as AIConversationMessage[]

test('chat machines and manual opens rank ahead of unused inventory without duplicating machines', () => {
    expect(terminalRows(targets, messages, '', []).map(row => row.id)).toEqual(['web', 'sandbox-a01234', 'alpha', 'host'])
    expect(terminalRows(targets, messages, '', ['Host:host'])[0].name).toBe('Server')
    expect(terminalRows(targets, [], '', [])).toHaveLength(4)
    expect(terminalRows(targets, messages, 'CONTAINER', []).map(row => row.name)).toEqual(['Web'])
    expect(terminalRows(targets, messages, 'sandbox', [])[0].output).toBe('Started')
})

test('history alone never creates a console link', () => {
    const rows = terminalRows([], messages, '', [])
    expect(rows).toHaveLength(1)
    expect(rows[0].href).toBeUndefined()
    expect(rows[0].kind).toBe('History')
})
