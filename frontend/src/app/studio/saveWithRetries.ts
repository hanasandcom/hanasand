const attemptWindow = 1700
const attempts = 3

export async function saveWithRetries<T>(save: (timeout: number) => Promise<T>, wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)), now = Date.now): Promise<T> {
    let failure: unknown
    for (let attempt = 0; attempt < attempts; attempt++) {
        const started = now()
        try { return await save(attemptWindow) }
        catch (error) {
            failure = error
            const remaining = Math.max(0, attemptWindow - (now() - started))
            if (remaining) await wait(remaining)
        }
    }
    throw failure
}
