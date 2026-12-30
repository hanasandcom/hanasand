import Link from 'next/link'
import { SlidersHorizontal } from 'lucide-react'
import Quantity from './quantity'
import { products, productLinks } from './packageProducts'
import { estimate, includedSeat, maximum, starter, type Package } from './estimate'

type Props = {
    limits: Package, index: number, name: string, setLimits: (limits: Package) => void,
    floor?: Package, quote: ReturnType<typeof estimate>
}

export default function PackageAllowances({ limits, index, name, setLimits, floor, quote }: Props) {
    function minimum(key: keyof Package) {
        const min = key === 'seats' ? 1 : key === 'ai' ? limits.seats * starter.ai : key === 'compute' ? starter.compute : 0
        return Math.max(min, floor?.[key] ?? 0)
    }
    return <>
        <div className='mt-3 grid gap-4 border-t border-ui-border pt-5 text-sm'>
            <h2 className='font-semibold'>{name} allowances</h2>
            <div className='grid gap-x-6 sm:grid-cols-2'>
                {products.map(([key, Icon, title, unit]) => (
                    <Link key={key} href={productLinks[key]} prefetch={false}
                        className='group flex items-center gap-3 border-b border-ui-border/60 py-3'>
                        <Icon size={16} aria-hidden className='shrink-0 text-ui-muted' />
                        <span className='group-hover:underline'>{title}
                            <span className='block text-xs text-ui-muted'>{unit}</span>
                        </span>
                        <span className='ml-auto font-medium tabular-nums'>{limits[key]}</span>
                    </Link>
                ))}
            </div>
            <p className='text-xs leading-5 text-ui-muted'>{includedSeat}
                {!floor && ' Sign in to manage your usage and billing.'}</p>
        </div>
        <details id='custom-plan' className='group'>
            <summary className='flex cursor-pointer list-none items-center justify-between py-2 text-sm text-ui-muted
                [&::-webkit-details-marker]:hidden'>
                Customize plan<SlidersHorizontal size={15}/>
            </summary>
            <div className='grid gap-x-10 md:grid-cols-2'>
                {products.map(([key, Icon, title, unit]) => (
                    <div key={key} className='flex min-h-14 items-center gap-3 border-b border-ui-border/60'>
                        <Icon size={18} aria-hidden className='shrink-0 text-ui-muted' />
                        <span className='grow text-sm font-medium'>{title}
                            <span className='block text-xs font-normal text-ui-muted'>{unit}</span></span>
                        <Quantity key={index} label={title} value={limits[key]} max={maximum[key]}
                            min={minimum(key)}
                            step={key === 'ai' ? 5 : 1}
                            change={next => {
                                const changed = { ...limits, [key]: next }
                                if (key === 'seats') {
                                    changed.ai = Math.max(floor?.ai ?? 0,
                                        Math.min(maximum.ai, limits.ai + (next - limits.seats) * starter.ai))
                                }
                                setLimits(changed)
                            }} />
                    </div>
                ))}
            </div>
            <details className='text-sm text-ui-muted'>
                <summary className='cursor-pointer py-2'>Rates and included usage</summary>
                {quote && <p className='py-2'>AI access after the allowance · {quote.freeAiSeats} seat · 0 kr</p>}
                <p className='py-2'>{quote?.name} · {quote?.base} kr/month. Extra usage is priced in whole blocks.</p>
                {quote?.items.map(({ key, price, units, rate, included }, i) => (
                    <div key={key} className='flex justify-between gap-3 border-t border-ui-border/50 py-2'>
                        <span>{products[i][2]} · {included} included · {rate} kr per {units}{key === 'ai' ? 'M tokens' : ' extra'}</span>
                        <span className='shrink-0'>{price} kr</span>
                    </div>
                ))}
            </details>
        </details>
    </>
}
