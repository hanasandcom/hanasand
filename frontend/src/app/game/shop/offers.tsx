'use client'

import { useEffect, useState } from 'react'

type Product = { key: string, amount: number, currency: string, gold: number }

export default function Offers() {
    const [products, setProducts] = useState<Product[] | null>(null)
    useEffect(() => {
        const controller = new AbortController()
        void fetch('/api/game-shop/catalog', { cache: 'no-store', signal: controller.signal })
            .then(async response => {
                if (!response.ok) return
                const data: unknown = await response.json()
                if (!controller.signal.aborted && data && typeof data === 'object' && Array.isArray((data as { products?: unknown }).products)) {
                    setProducts((data as { products: Product[] }).products)
                }
            }).catch(() => {})
        return () => controller.abort()
    }, [])
    return <section aria-labelledby='offers-title' className='rounded-2xl border border-ui-border bg-ui-panel p-6'>
        <h2 id='offers-title' className='text-xl font-semibold'>Offers</h2>
        {products?.length ? <><p className='mt-3 text-sm text-ui-muted'>Test offers · Purchases are not available yet.</p><ul className='mt-4 grid gap-3 sm:grid-cols-2'>
            {products.map(product => <li key={product.key} className='rounded-xl border border-ui-border p-4'><p className='font-semibold'>{product.gold.toLocaleString()} Gold</p><p className='mt-1 text-sm text-ui-muted'>{new Intl.NumberFormat('en', { style: 'currency', currency: product.currency.toUpperCase() }).format(product.amount / 100)}</p></li>)}
        </ul></> : <p className='mt-3 text-sm leading-6 text-ui-muted'>The shop is not available yet.</p>}
    </section>
}
