type FetchImplementation = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export function asFetch(implementation: FetchImplementation): typeof fetch {
  return Object.assign(implementation, { preconnect() {} })
}
