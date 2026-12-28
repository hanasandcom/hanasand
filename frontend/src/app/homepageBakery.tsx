import { useState } from 'react'
import { ArrowLeft, ArrowRight, Wheat } from 'lucide-react'

const menu = [['Butter croissant', 42], ['Cardamom knot', 48], ['Country sourdough', 85]] as const

export default function HomepageBakery({ pause, showLog }: { pause: () => void; showLog: () => void }) {
    const [ordering, setOrdering] = useState(false)
    const [counts, setCounts] = useState([0, 0, 0])
    const total = menu.reduce((sum, [, price], i) => sum + price * counts[i], 0)
    return (
        <section aria-label='Bakery website preview' onFocus={pause} onClick={pause} className='min-h-72 sm:min-h-80'>
            <div className='flex h-10 items-center justify-between px-4 text-xs'>
                <button className='inline-flex items-center gap-1 hover:underline' onClick={showLog}>
                    <ArrowLeft size={13} aria-hidden /> Terminal
                </button>
                <span className='text-emerald-300'>web-01:3000 · HTTP 200 OK</span>
            </div>
            <div className='min-h-64 sm:min-h-72 bg-[#fff2d9] px-[6%] font-sans text-[#542311] [container-type:inline-size]'>
                <div className='flex h-14 items-center justify-between border-b border-[#542311]/20'>
                    <button onClick={() => setOrdering(false)} className='flex items-center gap-1 font-serif text-xl font-bold tracking-tight'>
                        <Wheat size={19} aria-hidden /> Fjord Bakery
                    </button>
                    <span className='text-xs'>Oslo · 07–15</span>
                </div>
                {ordering ? (
                    <div className='py-3 text-sm'>
                        {menu.map(([name, price], i) => (
                            <div className='flex min-h-11 items-center gap-2 border-b border-[#542311]/15' key={name}>
                                <span className='mr-auto'>{name}</span>
                                <span className='text-xs'>{price} kr</span>
                                <button aria-label={`Remove ${name}`} disabled={!counts[i]} className='size-7 rounded-full bg-black/5 disabled:opacity-40'
                                    onClick={() => setCounts(counts.map((n, j) => i === j ? n - 1 : n))}>−</button>
                                <span>{counts[i]}</span>
                                <button aria-label={`Add ${name}`} className='size-7 rounded-full bg-black/10'
                                    onClick={() => setCounts(counts.map((n, j) => i === j ? n + 1 : n))}>+</button>
                            </div>
                        ))}
                        <div className='mt-4 flex items-center justify-between'>
                            <button className='inline-flex items-center gap-1' onClick={() => setOrdering(false)}><ArrowLeft size={14} /> Back</button>
                            <strong>Total · {total} kr</strong>
                        </div>
                    </div>
                ) : (
                    <div className='relative flex min-h-48 sm:min-h-56 flex-col items-start justify-center gap-4'>
                        <div className='font-serif text-[clamp(30px,9cqi,54px)] leading-[0.96] tracking-[-0.055em]'>
                            Fresh from<br /><em>the oven.</em>
                        </div>
                        <button onClick={() => setOrdering(true)}
                            className='inline-flex items-center gap-2 rounded-full bg-[#813414] px-4 py-2.5 text-xs font-semibold text-[#fff8ed]'>
                            View menu <ArrowRight size={14} aria-hidden />
                        </button>
                        {/* Petr Kratochvil, CC0. https://commons.wikimedia.org/wiki/File:Croissant-Petr_Kratochvil.jpg */}
                        <div role='img' aria-label='Golden butter croissant'
                            className='pointer-events-none absolute -right-[4%] top-[7%] h-[86%] w-[54%] bg-[url(/bakery-croissant.jpg)] bg-contain bg-center bg-no-repeat mix-blend-multiply' />
                        <a href='https://www.publicdomainpictures.net/view-image.php?image=12541&amp;picture=croissant'
                            target='_blank' rel='noopener noreferrer' className='absolute bottom-1 right-0 text-[10px] text-[#76472e] hover:underline'>
                            Photo by Petr Kratochvil
                        </a>
                    </div>
                )}
            </div>
        </section>
    )
}
