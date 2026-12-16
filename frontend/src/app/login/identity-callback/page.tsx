import IdentityCallbackClient from './pageClient'

export const dynamic = 'force-dynamic'

export default async function IdentityCallbackPage({
    searchParams,
}: {
    searchParams: Promise<{ code?: string, verifier?: string, path?: string }>
}) {
    const params = await searchParams
    return <IdentityCallbackClient code={params.code || ''} verifier={params.verifier || ''} path={params.path || '/'} />
}
