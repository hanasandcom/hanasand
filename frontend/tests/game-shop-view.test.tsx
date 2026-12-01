import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { AccountBalance } from '../src/app/game/shop/shop'

test('account states do not invent balances or duplicate Gold', () => {
    const unlinked = renderToStaticMarkup(<AccountBalance account={{ state: 'unlinked' }} />)
    const pending = renderToStaticMarkup(<AccountBalance account={{ state: 'migration_pending' }} />)
    const review = renderToStaticMarkup(<AccountBalance account={{ state: 'review' }} />)
    const linked = renderToStaticMarkup(<AccountBalance account={{ state: 'linked', gold: 123 }} />)
    expect(unlinked).toContain('Link your game account')
    expect(pending).toContain('reconciled')
    expect(review).toContain('being reviewed')
    expect(unlinked + pending + review).not.toContain('<dd')
    expect(linked).toContain('<dt>Gold</dt>')
    expect(linked).toContain('<dt>Gems</dt>')
    expect(linked).toContain('Unavailable')
    expect(linked).not.toContain('Coins')
    expect(linked).toContain('123</dd>')
})
