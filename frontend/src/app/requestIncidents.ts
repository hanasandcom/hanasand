import { normalizeIncidentFeed, type IncidentFeed } from './incidentFeed'

type IncidentFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export async function requestIncidents(params: URLSearchParams = new URLSearchParams(), fetcher: IncidentFetcher = fetch): Promise<IncidentFeed> {
    const query = params.toString()
    const response = await fetcher(`/api/public/incidents${query ? `?${query}` : ''}`, { cache: 'default' })
    if (!response.ok && response.status !== 202) throw new Error(`activity-status:${response.status}`)
    return normalizeIncidentFeed(await response.json())
}
