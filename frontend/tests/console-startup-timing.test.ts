import { expect, test } from 'bun:test'
import { containsStartupPwdMarker, ConsoleStartupProbe, elapsedSince, STARTUP_PWD_MARKER, startupPathFromStages } from '../src/components/vms/consoleStartupTiming'
import type { ProjectStartupTiming } from '../src/components/vms/consoleStartupTiming'

test('create to console duration ignores invalid timestamps and never goes negative', () => {
    expect(elapsedSince('2026-12-12T12:00:00.000Z', Date.parse('2026-12-12T12:00:01.250Z'))).toBe(1250)
    expect(elapsedSince('not-a-date', Date.now())).toBeUndefined()
    expect(elapsedSince('2026-12-12T12:00:02.000Z', Date.parse('2026-12-12T12:00:01.000Z'))).toBe(0)
})

test('startup path follows the observed setup branch, not an elapsed-time guess', () => {
    expect(startupPathFromStages(['Requesting VM', 'Starting VM', 'Syncing workspace files'])).toBe('warm')
    expect(startupPathFromStages(['Requesting VM', 'Starting VM', 'Looking up preview address'])).toBe('cold')
    expect(startupPathFromStages(['Requesting VM'])).toBe('unknown')
})

test('pwd verification requires the exact shell marker', () => {
    expect(containsStartupPwdMarker(`/home/sandbox\n${STARTUP_PWD_MARKER}\n`)).toBe(true)
    expect(containsStartupPwdMarker('pwd\n/home/sandbox\n')).toBe(false)
})

test('opt-in startup probe sends pwd once and records only marker confirmation', () => {
    const events: ProjectStartupTiming[] = []
    const sent: string[] = []
    const socket = { readyState: WebSocket.OPEN, send: (value: string) => sent.push(value) } as unknown as WebSocket
    const probe = new ConsoleStartupProbe()
    const options = { createStartedAt: new Date(Date.now() - 2500).toISOString(), verifyPwd: true,
        onTiming: timing => events.push(timing) }
    probe.ready(options, Date.now(), Date.now() - 50, 1, 1, socket)
    probe.ready(options, Date.now(), Date.now() - 50, 2, 2, socket)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('pwd && printf')
    probe.output(JSON.parse(sent[0]).data, options)
    expect(events.at(-1)?.pwdVerified).not.toBe(true)
    expect(events[0].createToConsoleReadyMs).toBeGreaterThanOrEqual(0)
    probe.output('/home/demo\r\n__HANASAND_STARTUP_', options)
    probe.output('PWD_OK__\r\n', { ...options, verifyPwd: false })
    expect(events.at(-1)?.pwdVerified).toBe(true)
    expect(events.at(-1)?.createToPwdMs).toBeGreaterThanOrEqual(0)
    probe.dispose()
})
