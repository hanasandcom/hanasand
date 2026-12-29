// One lock per active terminal, including duplicated tabs with cloned sessionStorage.
// Reuse idle slots so reopening a console recovers its running processes.
export async function claimShellSlot(name: string, signal: AbortSignal, locks = navigator.locks) {
    if (!locks) return crypto.getRandomValues(new Uint32Array(1))[0]
    const key = 'vm-shell:' + name
    let preferred = 0
    try { preferred = Number(sessionStorage.getItem(key)) } catch { /* Private storage may be disabled. */ }
    if (!Number.isSafeInteger(preferred) || preferred < 0) preferred = 0
    for (let index = -1; ; index++) {
        signal.throwIfAborted()
        if (index === preferred) continue
        const slot = index < 0 ? preferred : index
        const acquired = await new Promise<boolean>((resolve, reject) => {
            void locks.request(key + ':' + slot, { ifAvailable: true }, lock => {
                if (!lock || signal.aborted) return resolve(false)
                resolve(true)
                return new Promise<void>(release => signal.addEventListener('abort', () => release(), { once: true }))
            }).catch(reject)
        })
        if (acquired) {
            try { sessionStorage.setItem(key, String(slot)) } catch { /* Lock still protects this session. */ }
            return slot
        }
    }
}
