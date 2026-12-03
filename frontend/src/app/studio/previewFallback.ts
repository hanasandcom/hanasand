export async function loadWithFallback(primary: () => Promise<void>, fallback: (() => Promise<void>) | undefined, cancelled: () => boolean, onFallback: () => void) {
    try {
        await primary()
    } catch (error) {
        if (cancelled()) return
        if (!fallback) throw error
        onFallback()
        await fallback()
    }
}
