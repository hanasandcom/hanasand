type FetchImplementation = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export function asFetch(implementation: FetchImplementation): typeof fetch {
    const compatibleFetch: FetchImplementation = (input, init) => implementation(input, init)
    return Object.assign(compatibleFetch, { preconnect() {} })
}
