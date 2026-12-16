'use client'

export type DevicePublicJwk = { kty: 'EC'; crv: 'P-256'; x: string; y: string }
export type DeviceProof = { proof: string; publicJwk: DevicePublicJwk; url: string }

declare global {
    interface Window {
        hanasandDeviceProofReady?: Promise<{ publicJwk: DevicePublicJwk; create(token: string, method: string, url: string): Promise<DeviceProof>; sync(token?: string): Promise<void> }>
        hanasandDeviceProof?: { publicJwk: DevicePublicJwk; create(token: string, method: string, url: string): Promise<DeviceProof>; sync(token?: string): Promise<void> }
    }
}

export async function ensureDeviceProof() {
    if (typeof window === 'undefined') throw new Error('Device proof is only available in a browser.')
    if (!window.hanasandDeviceProofReady) throw new Error('Device proof setup has not started.')
    return window.hanasandDeviceProofReady
}

export async function getDevicePublicJwk() {
    return (await ensureDeviceProof()).publicJwk
}

export async function waitForDeviceProofController() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        throw new Error('Secure sign-in is unavailable in this browser.')
    }
    if (navigator.serviceWorker.controller) return

    await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
            reject(new Error('Secure sign-in setup is taking too long. Please reload and try again.'))
        }, 5000)
        const onControllerChange = () => {
            if (!navigator.serviceWorker.controller) return
            window.clearTimeout(timeout)
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
            resolve()
        }
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
        onControllerChange()
    })
}

export async function createDeviceProof(token: string, method: string, url: string) {
    return (await ensureDeviceProof()).create(token, method, url)
}
