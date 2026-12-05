import config from '@/config'

export type StudioDocument = { id: number, title: string, body: string, revision: number }
export type StudioPage = { id: number, title: string }

export const studioSlug = (title: string) => title.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'

export function studioPagePath(page: StudioPage, pages: StudioPage[] = []) {
    if (page.id === 1) return '/studio'
    const slug = studioSlug(page.title)
    const duplicate = pages.some(other => other.id < page.id && studioSlug(other.title) === slug)
    return `/studio/${duplicate ? `${slug}-${page.id}` : slug}`
}

export async function loadStudioPages(): Promise<StudioPage[]> {
    const response = await fetch(`${config.url.api}/studio/pages`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error('Studio pages could not be loaded.')
    const pages: unknown = await response.json()
    if (!Array.isArray(pages)) throw new Error('Invalid Studio pages.')
    return pages.filter((page): page is StudioPage => page && Number.isSafeInteger(page.id) && typeof page.title === 'string')
}

export function validStudio(value: unknown): value is StudioDocument {
    const document = value as StudioDocument | null
    return document !== null && Number.isSafeInteger(document.id) && document.id > 0 && document.id <= 32767
        && typeof document.title === 'string' && document.title.trim().length > 0
        && document.title.length <= 500 && !/[\r\n]/.test(document.title)
        && typeof document.body === 'string' && document.body.length <= 1_000_000
        && Number.isSafeInteger(document.revision) && document.revision >= 0
}

// Keep the local Buildings preview usable if asset preloads exhaust the anonymous API quota.
let localBuildingsDocument: { document: StudioDocument, fetchedAt: number } | undefined

export async function loadStudio(page = 1): Promise<StudioDocument | null> {
    const localBuildings = process.env.NODE_ENV === 'development' && page === 4
    if (localBuildings && localBuildingsDocument && Date.now() - localBuildingsDocument.fetchedAt < 5000) return localBuildingsDocument.document
    const response = await fetch(`${config.url.api}/studio?page=${page}`, {
        cache: 'no-store', signal: AbortSignal.timeout(10000),
    })
    if (response.status === 404) return null
    if (localBuildings && response.status === 429 && localBuildingsDocument) return localBuildingsDocument.document
    if (!response.ok) throw new Error('Studio could not be loaded.')
    const document = await response.json()
    if (!validStudio(document)) throw new Error('Invalid Studio document.')
    if (localBuildings) localBuildingsDocument = { document, fetchedAt: Date.now() }
    return document
}
