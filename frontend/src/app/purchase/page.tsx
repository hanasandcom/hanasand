import { cookies } from 'next/headers'
import Link from 'next/link'
import { authApiUrl } from '@/utils/auth/authApiUrl'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
import tokenIsValid from '@/utils/proxy/tokenIsValid'
import { verifiedOrder } from './order'
import Welcome from './welcome'

export const metadata = { title: 'Your purchase', robots: { index: false }, referrer: 'no-referrer' as const }

async function receipt(session?: string) {
    const store = await cookies()
    const id = store.get('id')?.value
    const token = store.get('access_token')?.value
    const secret = process.env.STRIPE_SECRET_KEY
    if (!id || !token || !secret || !(await tokenIsValid(token, id)).valid) return
    let path: string
    if (session !== undefined) {
        if (!/^cs_(live|test)_[a-zA-Z0-9]+$/.test(session)) return
        path = 'checkout/sessions/' + session + '?expand[]=invoice'
    } else {
        // Reopen the original confirmation from the current owner's billing page.
        const response = await fetch(authApiUrl().replace(/\/$/, '') + '/billing/subscription', {
            headers: { ...await serverDeviceProofHeaders({ id, token }), Authorization: 'Bearer ' + token, id },
            cache: 'no-store', signal: AbortSignal.timeout(10000),
        })
        if (!response.ok) return
        const status = await response.json()
        const sub = status.entitlements?.find((e: {planId: string}) => e.planId === 'workspace-package')?.quotas?.subscriptionId
        if (!/^sub_[a-zA-Z0-9]+$/.test(sub)) return
        path = 'checkout/sessions?limit=1&expand[]=data.invoice&subscription=' + sub
    }
    const response = await fetch('https://api.stripe.com/v1/' + path, {
        headers: { Authorization: 'Bearer ' + secret }, cache: 'no-store', signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) return
    const data = await response.json()
    const order = session ? data : data.data?.[0]
    return verifiedOrder(order, id)
}

export default async function Purchase({ searchParams }: { searchParams: Promise<{session_id?: string}> }) {
    const order = await receipt((await searchParams).session_id).catch(() => undefined)
    return <main className='mx-auto w-full max-w-xl px-5 py-16 text-ui-text md:py-24'>
        {order ? <Welcome key={order.subscription} {...order}/> : <section className='space-y-4'>
            <h1 className='text-2xl font-semibold'>We couldn’t verify this purchase</h1>
            <p className='text-sm text-ui-muted'>Check billing with the account you used at checkout before paying again.</p>
            <Link href='/subscription' className='inline-block underline'>Usage &amp; billing</Link>
        </section>}
    </main>
}
