'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { parseGameAccount, type GameAccount } from './account'

type Status = 'loading' | 'signed-out' | 'unavailable' | GameAccount

export default function GameShop() {
    const [status, setStatus] = useState<Status>('loading')
    const check = useCallback(async (signal?: AbortSignal) => {
        setStatus('loading')
        try {
            const response = await fetch('/api/game-shop', { cache: 'no-store', signal })
            const result = response.ok ? parseGameAccount(await response.json()) : null
            if (!signal?.aborted) setStatus(response.status === 401 ? 'signed-out' : result || 'unavailable')
        } catch {
            if (!signal?.aborted) setStatus('unavailable')
        }
    }, [])
    useEffect(() => {
        const controller = new AbortController()
        void check(controller.signal)
        return () => controller.abort()
    }, [check])

    return <main className='min-h-app-viewport bg-ui-canvas px-4 py-12 text-ui-text sm:px-8'>
        <div className='mx-auto grid max-w-3xl gap-8'>
            <header className='grid gap-3'>
                <Link href='/studio' className='w-fit text-sm text-ui-primary hover:underline'>← Back to Studio</Link>
                <p className='text-sm font-semibold uppercase tracking-wide text-ui-primary'>Hanasand game</p>
                <h1 className='text-4xl font-semibold sm:text-5xl'>Game shop</h1>
                <p className='max-w-xl text-lg text-ui-muted'>Your game balance and offers will appear here when the shop is ready.</p>
            </header>
            <section aria-labelledby='balance-title' className='rounded-2xl border border-ui-border bg-ui-panel p-6'>
                <h2 id='balance-title' className='text-xl font-semibold'>Your balance</h2>
                <div role='status' aria-live='polite' className='mt-4 text-sm leading-6 text-ui-muted'>
                    {status === 'loading' && <p>Checking your account…</p>}
                    {status === 'signed-out' && <p>Sign in to check your game account. <Link href='/login?path=%2Fgame%2Fshop' className='font-semibold text-ui-primary hover:underline'>Sign in</Link></p>}
                    {status === 'unavailable' && <p>Game balances are unavailable right now. Please try again later.</p>}
                    {typeof status === 'object' && <AccountBalance account={status} />}
                </div>
                {status === 'unavailable' && <button type='button' onClick={() => void check()} className='mt-4 rounded-lg border border-ui-border px-4 py-2 text-sm font-semibold hover:bg-ui-raised'>Try again</button>}
            </section>
            <section aria-labelledby='offers-title' className='rounded-2xl border border-ui-border bg-ui-panel p-6'>
                <h2 id='offers-title' className='text-xl font-semibold'>Offers</h2>
                <p className='mt-3 text-sm leading-6 text-ui-muted'>The shop is not available yet.</p>
            </section>
            <p className='text-sm leading-6 text-ui-muted'>To link your game account, open the game and follow the account linking steps there.</p>
        </div>
    </main>
}

export function AccountBalance({ account }: { account: GameAccount }) {
    if (account.state === 'unlinked') return <p>Link your game account to see your balance. Open the game and follow the account linking steps there.</p>
    if (account.state === 'migration_pending') return <p>Your game balance needs to be reconciled before it can be shown here.</p>
    return <dl className='grid grid-cols-2 gap-4'><div><dt>Gold</dt><dd className='mt-1 text-xl font-semibold text-ui-text'>{account.gold.toLocaleString()}</dd></div><div><dt>Gems</dt><dd className='mt-1 text-xl font-semibold text-ui-text'>{account.gems.toLocaleString()}</dd></div></dl>
}
