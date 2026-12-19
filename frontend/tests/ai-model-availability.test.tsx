import { expect, test } from 'bun:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ModelAvailabilityNotice } from '../src/components/ai/chat/ModelAvailabilityNotice'
import { resolveChatRequestAdapterState } from '../src/components/ai/chatRequestAdapterState'

test('model startup explains the usual wait and preserves the draft', () => {
    const html = renderToStaticMarkup(React.createElement(ModelAvailabilityNotice, {
        availability: { state: 'starting', since: new Date().toISOString(), expectedWaitSeconds: 60 },
    }))
    expect(html).toContain('role="status"')
    expect(html).toContain('Warming up your AI')
    expect(html).toContain('Usually ready in about a minute')
    expect(html).toContain('Your draft stays here')
})

test('a long outage gets a reconnecting message', () => {
    const html = renderToStaticMarkup(React.createElement(ModelAvailabilityNotice, {
        availability: { state: 'unavailable', since: new Date().toISOString() },
    }))
    expect(html).toContain('The model is taking longer than usual')
    expect(html).toContain('We’re reconnecting now')
})

test('startup status keeps prompts blocked while the model loads', () => {
    const state = resolveChatRequestAdapterState(null, false, true, 0, null, false, {
        state: 'starting', since: new Date().toISOString(), expectedWaitSeconds: 60,
    })
    expect(state.modelAvailable).toBe(false)
    expect(state.blockedReason).toBeNull()
    expect(state.modelAvailability?.state).toBe('starting')
})
