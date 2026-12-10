import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { queryParamValue } from '@/utils/pagination'
import { identityAuthUrl } from '@/utils/auth/identityRedirect'

// Keep existing registration links pointed at the signup page.
export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
    const params = await searchParams
    const requestHeaders = await headers()
    redirect(identityAuthUrl('signup', queryParamValue(params.path), requestHeaders.get('host')))
}
