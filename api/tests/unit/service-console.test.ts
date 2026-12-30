import { expect, test } from 'bun:test'
import { observations, incidentMessages } from '../../src/utils/recovery/incident.ts'

test('invalid, incomplete or inconsistent metrics remain unknown', () => {
    expect(observations({ hours: 48, sampled: 1000, severe: 0, afterLaunch: 0, monitorFailures: -1 }))
        .toEqual({ hours: 1, sampled: null, severe: null, afterLaunch: null, monitorFailures: null })
    expect(observations({ hours: 6, sampled: 10, severe: 1, afterLaunch: 2, monitorFailures: 0 }))
        .toEqual({ hours: 6, sampled: 10, severe: 1, afterLaunch: null, monitorFailures: 0 })
})

test('report prompt omits service identifiers, URLs, free text and unknown status values', () => {
    const messages = incidentMessages({ hours: 24, sampled: 4, severe: 1, service: 'secret', log: 'secret', url: 'secret' }, {
        launches: [{ status: 'secret', at: new Date() }],
        resources: { samples: 2, peak_cpu: 95, peak_ram: 66, latest: new Date() }, recovery: null,
    })
    expect(JSON.stringify(messages)).not.toContain('secret')
    expect(JSON.parse(messages[1].content).host.peak_cpu).toBe(95)
})
