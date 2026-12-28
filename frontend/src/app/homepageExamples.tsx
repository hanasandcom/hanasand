import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { scenes } from './homepageScenes'

type Props = {
    scene: number
    progress: number
    onSelect: (index: number) => void
}

export default function HomepageExamples({ scene, progress, onSelect }: Props) {
    const rail = useRef<HTMLDivElement>(null)
    const scroll = (index: number) => {
        const node = rail.current
        if (!node) return
        node.scrollTo({
            left: Math.max(0, Math.min(index, scenes.length - 3)) * node.clientWidth / 3,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
    }
    useEffect(() => {
        scroll(scene - 1)
    }, [scene])

    const move = (direction: number) => {
        const node = rail.current
        if (!node) return
        const next = Math.round(node.scrollLeft * 3 / node.clientWidth) + direction
        scroll(next < 0 ? scenes.length - 3 : next > scenes.length - 3 ? 0 : next)
    }
    const arrow = 'grid min-h-12 place-items-center text-zinc-400 hover:bg-white/5 hover:text-white'
    return (
        <div className='grid grid-cols-[10%_80%_10%] border-t border-white/10 font-sans text-sm'>
            <span role='progressbar' className='sr-only' aria-label={scenes[scene].label + ' progress'} aria-valuenow={Math.round(progress * 100)} />
            <button type='button' aria-label='Previous examples' className={arrow} onClick={() => move(-1)}>
                <ChevronLeft size={18} aria-hidden />
            </button>
            <div ref={rail} role='group' aria-label='Browse examples'
                className='flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]'>
                {scenes.map(({ label }, index) => (
                    <button key={label} type='button' aria-pressed={scene === index} onClick={() => onSelect(index)}
                        className='relative min-w-0 shrink-0 basis-1/3 snap-start text-[clamp(11px,3vw,14px)] text-zinc-400 hover:text-white aria-pressed:bg-white/5 aria-pressed:text-white'>
                        {scene === index && <span className='absolute inset-x-0 top-0 h-0.5 bg-emerald-300/20'>
                            <span className='block h-full origin-left bg-emerald-300' style={{ transform: `scaleX(${progress})` }} />
                        </span>}
                        {label}
                    </button>
                ))}
            </div>
            <button type='button' aria-label='Next examples' className={arrow} onClick={() => move(1)}>
                <ChevronRight size={18} aria-hidden />
            </button>
        </div>
    )
}
