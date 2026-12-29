import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { EditorEmptyState } from '../src/components/share/editorEmptyState'

test('empty editor keeps templates collapsed until requested', () => {
    const html = renderToStaticMarkup(
        <EditorEmptyState onInsertTemplate={() => {}} />,
    )

    expect(html).not.toContain('Start typing')
    expect(html).toContain('<details')
    expect(html).not.toContain('<details open')
    for (const label of ['Minimal page', 'API handler', 'Runbook', 'Blank markdown']) {
        expect(html).toContain(label)
    }
    expect(html.match(/<button/g)).toHaveLength(4)
})
