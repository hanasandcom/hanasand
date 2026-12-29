import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { authApiUrl } from '@/utils/auth/authApiUrl'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
import type { Package } from '@/app/pricing/estimate'

export async function reservePayment(id: string, token: string, body: URLSearchParams, total: number, limits?: Package) {
    // Identical retries within the same half-hour reuse both the Stripe session and its reservation.
    const interval = Math.floor(Date.now()/1800000)
    body.set('expires_at',String(interval*1800 + 3900))
    const key = createHash('sha256').update(body.toString()).digest('hex')
    body.set('metadata[checkout_key]',key)
    const response = await fetch(authApiUrl().replace(/\/$/, '') + '/billing/reserve', {
        method: 'POST',
        headers: { ...await serverDeviceProofHeaders({id,token}), Authorization:'Bearer '+token, id, 'Content-Type':'application/json' },
        body: JSON.stringify({ key, total, plan: body.get('metadata[plan_id]'), limits }),
        cache:'no-store', signal:AbortSignal.timeout(10000),
    })
    if (response.status===422) return NextResponse.json({error:'Check your monthly limit and pending payments.'},{status:422})
    if (!response.ok || !(await response.json()).reserved) return NextResponse.json(
        {error:'Could not verify monthly spending.'},{status:503})
    return key
}
