export async function prepareVmConsole(name: string, api: string, id: string, token: string, status: (message: string) => void, signal: AbortSignal, request: typeof fetch = fetch) {
    const headers = { id, Authorization: `Bearer ${token}` }
    status('Checking container…')
    const details = await request(`${api}/vm/${encodeURIComponent(name)}`, { headers, cache: 'no-store', signal })
    if (details.status === 404) throw new Error('Container not found in this workspace.')
    if (details.status === 403) throw new Error('You do not have access to this container.')
    if (!details.ok) throw new Error('Unable to check container status.')
    const response = await details.json()
    const vm = Array.isArray(response) ? response[0] : response
    if (!vm || typeof vm !== 'object') throw new Error('Unable to check container status.')
    if (String(vm.status).toLowerCase() === 'stopped') {
        status('Starting container…')
        const result = await request(`${api}/vm/${encodeURIComponent(name)}/start`, { method: 'POST', headers, signal })
        if (!result.ok) {
            const error = await result.json().catch(() => null)
            throw new Error(error?.error || 'Unable to start container.')
        }
        status('Container started. Opening console…')
    }
}
