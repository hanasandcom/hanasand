import { previewEndpoint } from '@/utils/toolHandoffs'
import LinkPageClient from './pageClient'
import type { Metadata } from 'next'
import { buildRouteMetadata } from '../seo'
import { queryParamValue } from '@/utils/pagination'

export const metadata: Metadata = buildRouteMetadata({
    title: 'Service Check',
    description: 'Create a permitted endpoint check and share a Hanasand result link.',
    path: '/test',
    keywords: ['service check', 'endpoint test', 'hanasand'],
})

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    const params = await searchParams
    const created = queryParamValue(params.created)
    const id = queryParamValue(params.id)

    return (
        <main className='grid min-h-app-viewport w-full place-items-center bg-ui-canvas px-4 py-10 text-ui-text md:px-10'>
            <div className='grid w-full max-w-5xl gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center'>
                <LinkPageClient initialEndpoint={previewEndpoint(queryParamValue(params.preview))} serverId={id} created={created} missingTestId={params.null ? id : undefined} />
            </div>
        </main>
    )
}
