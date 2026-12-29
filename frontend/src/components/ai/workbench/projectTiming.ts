const phaseNames = {
    files: 'Prepare files', vm: 'VM request', status: 'VM status checks',
    pause: 'Polling delay', sync: 'Workspace sync wait', preview: 'Preview lookup',
} as const

export type ProjectTrace = [keyof typeof phaseNames, number][]

// Markers identify the start of each blocking operation. Concurrent editor sync
// only contributes the wait after VM confirmation. Clip at pwd if already shown.
export function projectWaits(trace: unknown, start: number, finish: number) {
    if (!Array.isArray(trace) || !trace.length || !Number.isFinite(start) || finish <= start) return []
    const waits = new Map<string, number>()
    let previous = 0
    for (const entry of trace) {
        if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Object.hasOwn(phaseNames, entry[0])
            || !Number.isFinite(entry[1]) || entry[1] < previous || entry[1] > finish) return []
        previous = entry[1]
    }
    let cursor = start
    function add(label: string, until: number) {
        if (until <= cursor) return
        waits.set(label, (waits.get(label) ?? 0) + until - cursor)
        cursor = until
    }
    add('Tool dispatch', trace[0][1])
    for (const [index, [phase]] of (trace as ProjectTrace).entries()) {
        add(phaseNames[phase], trace[index + 1]?.[1] ?? finish)
    }
    return [...waits]
}
