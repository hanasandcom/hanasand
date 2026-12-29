import { expect, test } from 'bun:test'
import { startConsoleSession } from '../../src/utils/vms/consoleSession.ts'

const waitFor = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await Bun.sleep(5)
    expect(check()).toBe(true)
}

test('keeps boot output during restart and reconnects the shell without recreating the browser session', async () => {
    const messages: Array<{ type: string; message?: string; data?: string }> = []
    let exit = () => {}, bootOutput = (data: string) => { void data }
    let state = 'Running', shells = 0, closes = 0
    const input: string[] = []
    const session = startConsoleSession('cashflow', message => messages.push(message as typeof messages[number]), {
        state: async () => state,
        boot: async (_name, output) => { bootOutput = output; return { close: () => { closes++ } } },
        shell: async (_name, _output, onExit) => {
            shells++; exit = onExit
            return { username: 'cashflow', close: () => { closes++ }, write: value => { input.push(value) }, resize: () => {} }
        },
    }, 5)
    try {
        await waitFor(() => shells === 1)
        bootOutput('reboot: Restarting system\r\n')
        state = 'Stopped'; exit()
        await waitFor(() => messages.some(message => message.message?.includes('(stopped)')))
        session.write('must not reach boot console')
        expect(input).toEqual([])
        bootOutput('\u001b[0;1;')
        bootOutput('39m[ OK ]\u001b[0m Starting services\r\n')
        state = 'Running'
        await waitFor(() => shells === 2)
        expect(messages.filter(message => message.type === 'ready')).toHaveLength(2)
        expect(messages.some(message => message.type === 'boot-output' && message.data === '[ OK ] Starting services\n')).toBe(true)
        expect(messages.some(message => message.type === 'closed')).toBe(false)
        session.write('whoami\r')
        expect(input).toEqual(['whoami\r'])
    } finally { session.close() }
    expect(closes).toBe(2)
})

test('ordinary shell exit reconnects without claiming the VM restarted; failed agent and host checks retry', async () => {
    const statuses: string[] = []
    let exit = () => {}, calls = 0, states = 0, ready = 0
    const session = startConsoleSession('cashflow', message => {
        const value = message as { type: string; message: string }
        if (value.type === 'ready') ready++
        if (value.type === 'status') statuses.push(value.message)
    }, {
        state: async () => { if (++states === 2) throw new Error('host temporarily down'); return 'Running' },
        boot: async () => ({ close: () => {} }),
        shell: async (_name, _output, onExit) => {
            if (++calls === 2) throw new Error('agent unavailable')
            exit = onExit
            return { username: 'cashflow', close: () => {}, write: () => {}, resize: () => {} }
        },
    }, 5)
    try {
        await waitFor(() => ready === 1); exit()
        await waitFor(() => ready === 2)
        expect(statuses.some(status => status.includes('restarting'))).toBe(false)
        expect(statuses.some(status => status.includes('Retrying automatically'))).toBe(true)
    } finally { session.close() }
})

test('closing during connection closes late channels and stops all further output and retries', async () => {
    let release: (value: string) => void = () => {}, calls = 0
    const session = startConsoleSession('cashflow', () => { throw new Error('Output after close') }, {
        state: () => new Promise(resolve => { release = resolve }),
        boot: async () => { calls++; return { close: () => {} } },
        shell: async () => { throw new Error('Unexpected shell') },
    }, 5)
    session.close(); release('Running')
    await Bun.sleep(20)
    expect(calls).toBe(0)
})

test('reports a provisioning wait while the VM has not appeared on its host', async () => {
    const statuses: string[] = []
    let calls = 0
    const session = startConsoleSession('new-vm', message => {
        const value = message as { type: string; message?: string }
        if (value.type === 'status' && value.message) statuses.push(value.message)
    }, {
        state: async () => { calls++; throw new Error('Instance not found') },
        boot: async () => { throw new Error('Boot console must wait for the VM') },
        shell: async () => { throw new Error('Shell must wait for the VM') },
    }, 5)
    try {
        await waitFor(() => statuses.some(status => status.includes('prepare this VM')))
        expect(calls).toBeGreaterThan(0)
    } finally { session.close() }
})

test('reuses the same terminal key after a dropped guest channel', async () => {
    const keys: Array<string | undefined> = []
    const key = 'ab'.repeat(16)
    let disconnect = () => {}
    const session = startConsoleSession('cashflow', () => {}, {
        state: async () => 'Running',
        boot: async () => ({ close() {} }),
        shell: async (_name, _output, onExit, terminalKey) => {
            keys.push(terminalKey)
            disconnect = onExit
            return { username: 'cashflow', close() {}, write() {}, resize() {} }
        },
    }, 5, key)
    try {
        await waitFor(() => keys.length === 1)
        disconnect()
        await waitFor(() => keys.length === 2)
        expect(keys).toEqual([key, key])
    } finally { session.close() }
})

test('an initial pending claim retries promptly without opening channels before assignment', async () => {
    let states = 0, boots = 0, shells = 0
    const session = startConsoleSession('new-site', () => {}, {
        state: async () => ++states === 1 ? null : 'Running',
        boot: async () => { boots++; return { close() {} } },
        shell: async () => {
            shells++
            return { username: 'new-site', close() {}, write() {}, resize() {} }
        },
    })
    try {
        await Bun.sleep(20)
        expect([states, boots, shells]).toEqual([1, 0, 0])
        await waitFor(() => shells === 1)
        expect([states, boots, shells]).toEqual([2, 1, 1])
    } finally { session.close() }
})

test('a stalled warm claim falls back to the normal interval without opening a shell', async () => {
    let checks = 0
    const session = startConsoleSession('pending-site', () => {}, {
        state: async () => { checks++; return null },
        boot: async () => { throw new Error('Unexpected boot channel') },
        shell: async () => { throw new Error('Unexpected shell') },
    })
    try {
        await Bun.sleep(3500)
        expect(checks).toBe(13)
    } finally { session.close() }
})

test('a slow read-only serial channel never delays shell input and closes on late arrival', async () => {
    let unblock!: () => void
    const gate = new Promise<void>(resolve => { unblock = resolve })
    const written: string[] = []
    let ready = false, closed = 0
    const session = startConsoleSession('sandbox-ade001', message => {
        if ('type' in message && message.type === 'ready') ready = true
        return true
    }, {
        state: async () => 'Running',
        boot: async () => { await gate; return { close: () => { closed++ } } },
        shell: async () => ({ username: 'sandbox-ade001', close: () => {}, resize: () => {}, write: value => { written.push(value) } }),
    })
    try {
        await waitFor(() => ready)
        session.write('pwd\r')
        expect(written).toEqual(['pwd\r'])
    } finally { session.close(); unblock() }
    await waitFor(() => closed === 1)
})

test('a single running instance observation is reused for the shell attempt', async () => {
    const instance = { name: 'sandbox-123456', status: 'Running', config: {}, etag: 'abc' }
    let received: unknown
    const session = startConsoleSession(instance.name, () => true, {
        state: async () => instance,
        boot: async () => ({ close() {} }),
        shell: async (name, _output, _exit, _key, observed) => {
            received = observed
            return { username: name, write() {}, resize() {}, close() {} }
        },
    })
    try {
        await Bun.sleep(5)
        expect(received).toBe(instance)
    } finally { session.close() }
})
