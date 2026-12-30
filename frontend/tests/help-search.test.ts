import { expect, test } from 'bun:test'
import { searchTopics } from '../src/app/help/topics'
import { tools } from '../src/utils/routes/toolCatalog'

test('every catalog product has a guide and an answer', () => {
    for (const tool of tools) {
        const guides = searchTopics(false, tool.title, tool.slug, tool.area)
        expect(guides).toHaveLength(1)
        expect(guides[0].product.href).toBe(tool.href)
        expect(guides[0].steps.length).toBeGreaterThanOrEqual(2)
        expect(searchTopics(true, tool.title, tool.slug, 'All')[0].answer.length).toBeGreaterThan(0)
    }
})

test('search recognizes error codes, instructions and common terms', () => {
    for (const faq of [false, true]) {
        const examples = [['403 API-key', 'api'], ['forgot password', 'account'], ['slow service', 'tests'], ['SHA-256', 'download']]
        for (const [query, slug] of examples) {
            expect(searchTopics(faq, query, '', 'All').map(row => row.product.slug)).toContain(slug)
        }
        expect(searchTopics(faq, 'reset', 'containers', 'All')).toHaveLength(0)
        expect(searchTopics(faq, '403', '', 'Secure')).toHaveLength(0)
    }
})
