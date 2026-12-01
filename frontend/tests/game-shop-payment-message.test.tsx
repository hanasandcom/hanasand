import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { PaymentMessage } from '../src/app/game/shop/order/status'

test('processing and failure do not claim Gold has been credited', () => {
    expect(renderToStaticMarkup(<PaymentMessage status='pending' />)).toContain('payment is processing')
    expect(renderToStaticMarkup(<PaymentMessage status='failed' />)).toContain('Gold has not been added')
})
