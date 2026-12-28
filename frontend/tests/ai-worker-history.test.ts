import { expect, test } from 'bun:test'
import { chatHistory } from '../src/components/ai/workbench/promptMessageBuilder'
test('preserves worker records even when a prior assistant denied delegation', () => {
    const toolActivities = [1,2,3].flatMap(i=>[
        {id:'agent-'+i+'-start-1', label:'Write', reply:'draft'},
        {id:'agent-'+i+'-end-2', label:'Write', reply:'story '+i},
    ])
    const rows = chatHistory([{role:'assistant',content:'Zero.',metadata:{toolActivities}} as AIConversationMessage], 'How many?')
    const records = JSON.parse(rows[0].content.split('[Agent run] ')[1])
    expect(records.map((row: {reply: string})=>row.reply)).toEqual(['story 1','story 2','story 3'])
})
