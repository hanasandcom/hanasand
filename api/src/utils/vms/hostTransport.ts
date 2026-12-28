import https from 'node:https'
import type { LookupFunction } from 'node:net'
import { Readable } from 'node:stream'
import WebSocket from 'ws'
import config from '#constants'

const addresses: Record<string,string> = { inspur: '128.39.142.218', ovhcloud: '192.99.32.185' }
export const supportedHost = (host: string) => Object.hasOwn(addresses, host)
export const otherHost = (host: string) => host === 'inspur' ? 'ovhcloud' : host === 'ovhcloud' ? 'inspur' : null
export const supportedVmHostPath = (path: string) => path.startsWith('/vm/') && !path.includes('..') || isInternalProvisionPath(path) || isInternalConsolePath(path) || isInternalStatusPath(path) || isInternalActionPath(path)

export function pinnedHostLookup(address: string): LookupFunction {
    return (_hostname, options, callback) => {
        if (options.all) {
            callback(null, [{ address, family: 4 }])
            return
        }
        callback(null, address, 4)
    }
}

export function internalHostAuthorizationCandidates(current?: string, previous?: string) {
    return [current, previous]
        .filter((token, index, tokens): token is string => Boolean(token) && tokens.indexOf(token) === index)
        .map(token => 'Bearer ' + encodeURIComponent(token))
}

export function internalHostRequestHeaders(headers?: HeadersInit, authorization = 'Bearer ') {
    return { ...Object.fromEntries(new Headers(headers).entries()), authorization, 'user-agent': 'hanasand_internal' }
}

export function internalHostWebSocketTarget(host: string, path: string) {
    if (!supportedHost(host) || !isInternalConsolePath(path)) throw new Error('Unsupported container host websocket.')
    const authorizations = internalHostAuthorizationCandidates(config.vm_api_token, process.env.VM_API_TOKEN_PREVIOUS)
    return {
        url: 'wss://internal.hanasand.com/api' + path,
        address: addresses[host],
        // Use the rotation overlap token because a WebSocket handshake cannot be retried transparently.
        authorization: authorizations.at(-1) || 'Bearer ',
    }
}

export function internalHostWebSocket(host: string, path: string, terminalKey?: string) {
    const target = internalHostWebSocketTarget(host, path)
    const agent = new https.Agent({ lookup: pinnedHostLookup(target.address) })
    const socket = new WebSocket(target.url, {
        agent,
        headers: internalHostRequestHeaders(terminalKey ? { 'x-hanasand-terminal': terminalKey } : undefined, target.authorization),
        handshakeTimeout: 10000,
    })
    socket.once('close', () => agent.destroy())
    socket.once('error', () => agent.destroy())
    return socket
}

// Pin the selected host's address while retaining normal TLS hostname/certificate verification.
export async function internalHostFetch(host: string, path: string, options: RequestInit = {}) {
    if (!supportedHost(host) || !supportedVmHostPath(path)) throw new Error('Unsupported container host request.')
    const url = new URL('https://internal.hanasand.com/api' + path)
    const headers = Object.fromEntries(new Headers(options.headers).entries())
    const authorizations = internalHostAuthorizationCandidates(config.vm_api_token, process.env.VM_API_TOKEN_PREVIOUS)
    // The local public proxy sends password requests back to the browser-authenticated handler.
    const localPassword = host === config.vm_host_id && options.method === 'POST'
        && /^\/vm\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}\/sudo-password$/.test(path)
    const request = (authorization: string) => {
        if (!localPassword) return requestPinnedHost(url, addresses[host], options, headers, authorization)
        const base = config.internal_api === 'https://internal.hanasand.com/api' ? 'http://internal:8200/api' : config.internal_api
        return fetch(base + path, {
            ...options, redirect: 'error', signal: options.signal ?? AbortSignal.timeout(15000),
            headers: internalHostRequestHeaders(headers, authorization),
        })
    }
    const response = await request(authorizations[0] || 'Bearer ')
    const fallbackAuthorization = authorizations[1]
    if (response.status !== 401 || !fallbackAuthorization || options.body instanceof ReadableStream) return response
    // Other host APIs may still accept the previous token while a rotation is in progress.
    await response.body?.cancel().catch(() => {})
    return request(fallbackAuthorization)
}

function requestPinnedHost(url: URL, address: string, options: RequestInit, headers: Record<string, string>, authorization: string) {
    return new Promise<Response>((resolve, reject) => {
        const requestHeaders = internalHostRequestHeaders(headers, authorization)
        const req = https.request(url, {
            method: options.method || 'GET', headers: requestHeaders, timeout: 120000,
            lookup: pinnedHostLookup(address),
            signal: options.signal || undefined,
        }, response => {
            const resultHeaders = new Headers()
            for (const [name,value] of Object.entries(response.headers)) if (value !== undefined) resultHeaders.set(name, Array.isArray(value) ? value.join(', ') : value)
            resolve(new Response(Readable.toWeb(response) as ReadableStream, { status: response.statusCode || 502, headers: resultHeaders }))
        })
        req.on('error', reject)
        req.on('timeout', () => req.destroy(new Error('Container host request timed out.')))
        if (options.body instanceof ReadableStream) {
            const stream = Readable.fromWeb(options.body as import('node:stream/web').ReadableStream)
            stream.on('error', error => req.destroy(error)); stream.pipe(req)
        } else req.end(options.body as string | Buffer | undefined)
    })
}
export async function hostJson<T = Record<string,unknown>>(host: string, name: string, suffix = '/recovery', body?: unknown): Promise<T> {
    const response = await internalHostFetch(host, '/vm/' + encodeURIComponent(name) + suffix, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const result = await response.json()
    if (!response.ok) throw Object.assign(new Error(result.error || 'Container host request failed.'), { statusCode: response.status })
    return result as T
}
export type HostInstance = { name: string; status: string; type: string; ephemeral: boolean; config: Record<string,string>; expanded_devices: Record<string,Record<string,string>> }
export type HostState = { instance: HostInstance; state: { status: string; network?: Record<string,{ addresses?: Array<{family: string;scope: string;address: string}> }> } }
export const inspectHostVm = (host: string, name: string) => hostJson<HostState>(host, name)

function isInternalProvisionPath(path: string) {
    const match = /^\/vms\/internal\/([^/]+)\/provision$/.exec(path)
    if (!match) return false
    try {
        return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(decodeURIComponent(match[1]))
    } catch {
        return false
    }
}

function isInternalConsolePath(path: string) {
    const match = /^\/vms\/internal\/([^/]+)\/console$/.exec(path)
    if (!match) return false
    try {
        return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(decodeURIComponent(match[1]))
    } catch {
        return false
    }
}

function isInternalStatusPath(path: string) {
    const match = /^\/vms\/internal\/([^/]+)\/status$/.exec(path)
    if (!match) return false
    try {
        return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(decodeURIComponent(match[1]))
    } catch {
        return false
    }
}

function isInternalActionPath(path: string) {
    const match = /^\/vms\/internal\/([^/]+)\/(start|stop|restart)$/.exec(path)
    if (!match) return false
    try {
        return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(decodeURIComponent(match[1]))
    } catch {
        return false
    }
}
