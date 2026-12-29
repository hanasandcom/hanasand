import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { EditorEmptyState } from '../src/components/share/editorEmptyState'

test('empty editor keeps templates collapsed until requested', () => {
    const html = renderToStaticMarkup(
        <EditorEmptyState displayLineNumbers onInsertTemplate={() => {}} />,
    )

    expect(html).toContain('Start typing')
    expect(html).toContain('<details')
    expect(html).not.toContain('<details open')
    for (const label of ['Minimal page', 'API handler', 'Runbook', 'Blank markdown']) {
        expect(html).toContain(label)
    }
    expect(html.match(/<button/g)).toHaveLength(4)
    expect(html).toContain('pl-12')
})

test('empty editor adjusts its hint when line numbers are hidden', () => {
    const html = renderToStaticMarkup(<EditorEmptyState displayLineNumbers={false} />)

    expect(html).toContain('pl-3')
    expect(html).not.toContain('pl-12')
})
