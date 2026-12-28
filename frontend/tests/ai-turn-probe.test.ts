import { test, expect } from 'bun:test'
import { probeTurn } from '../src/components/ai/workbench/turnProbe'

test('a silent turn needs an explicit matching missing response before retry', async () => {
    for (const active of [true, false]) {
        const socket = Object.assign(new EventTarget(), {
            send(payload: string) {
                const { nonce } = JSON.parse(payload)
                for (const reply of [{nonce:'wrong',active:false}, {nonce,active}]) {
                    this.dispatchEvent(new MessageEvent('message', {
                        data: JSON.stringify({type:'turn_probe_result', ...reply}),
                    }))
                }
            },
        })
        expect(await probeTurn(socket as unknown as WebSocket, 'conversation','turn')).toBe(active ? 'active' : 'missing')
    }
})
