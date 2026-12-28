import { expect, test } from 'bun:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ComposerStatus } from '../src/components/ai/chat/ComposerStatus'
import { resolveChatRequestAdapterState } from '../src/components/ai/chatRequestAdapterState'

for (const state of ['starting', 'unavailable'] as const) test(`shows the same restart notice while ${state}`, () => {
    const html = renderToStaticMarkup(React.createElement(ComposerStatus, { blockedReason: null, availability: { state, since: new Date().toISOString(), expectedWaitSeconds: 60 } }))
    expect(html).toContain('role="status"')
    expect(html).toContain('Restarting...')
    expect(html).toContain('Usually ready in a few seconds')
    expect(html).not.toContain('Your draft stays here')
})

test('startup status marks the model offline while the model loads', () => {
    const state = resolveChatRequestAdapterState(null, false, true, 0, false, {
        state: 'starting', since: new Date().toISOString(), expectedWaitSeconds: 60,
    })
    expect(state.modelAvailable).toBe(false)
    expect(state.blockedReason).toBeNull()
    expect(state.modelAvailability?.state).toBe('starting')
})
