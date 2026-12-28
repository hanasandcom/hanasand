import { useEffect, useRef, useState } from 'react'
import { scenes } from './homepageScenes'

type Props = {
    scene: number
    progress: number
    onSelect: (index: number) => void
}

const wrap = (i: number) => (i + scenes.length) % scenes.length

export default function HomepageExamples({ scene, progress, onSelect }: Props) {
    const rail = useRef<HTMLDivElement>(null)
    const drag = useRef<number | null>(null)
    const suppressClick = useRef(false)
    const [first, setFirst] = useState(0)
    const [offset, setOffset] = useState(0)
    const move = (amount: number) => setFirst(start => wrap(start + amount))

    useEffect(() => {
        setFirst(start => {
            const position = wrap(scene - start)
            if (position === 1 || (scene === 0 && start === 0)) return start
            return wrap(scene - 1)
        })
    }, [scene])

    useEffect(() => {
        const node = rail.current
        if (!node) return
        let distance = 0
        let last = 0
        let previous = 0
        function wheel(event: WheelEvent) {
            const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0)
            if (!delta) return
            event.preventDefault()
            const now = performance.now()
            if (now - previous > 220) distance = 0
            previous = now
            distance += delta * (event.deltaMode === 1 ? 16 : 1)
            if (Math.abs(distance) >= 32 && now - last > 160) {
                move(Math.sign(distance))
                distance = 0
                last = now
            }
        }
        node.addEventListener('wheel', wheel, { passive: false })
        return () => node.removeEventListener('wheel', wheel)
    }, [])

    return (
        <div style={{ gridTemplateColumns: '13% 74% 13%' }} className='relative grid min-h-12 border-t border-white/10 font-sans text-sm'>
            <span role='progressbar' className='sr-only' aria-label={scenes[scene].label + ' progress'} aria-valuenow={Math.round(progress * 100)} />
            <button type='button' aria-label='Previous examples' title={scenes[wrap(first - 1)].label}
                onClick={() => move(-1)}
                className='flex items-center justify-end overflow-hidden bg-linear-to-r from-white/10 to-transparent text-xs text-zinc-300 hover:bg-white/5 hover:text-white'>
                <span className='shrink-0 px-1' style={{ maskImage: 'linear-gradient(to right, transparent, black 95%)' }}>{scenes[wrap(first - 1)].label}</span>
            </button>
            <div ref={rail} role='group' aria-label='Browse examples'
                className='relative touch-pan-y select-none overflow-clip [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]'
                onPointerDown={event => {
                    drag.current = event.clientX
                    suppressClick.current = false
                }}
                onPointerMove={event => {
                    if (drag.current === null) return
                    const dx = event.clientX - drag.current
                    if (Math.abs(dx) < 6) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                    suppressClick.current = true
                    setOffset(Math.max(-33, Math.min(33, dx * 100 / event.currentTarget.clientWidth)))
                }}
                onPointerUp={event => {
                    if (drag.current !== null) {
                        const dx = event.clientX - drag.current
                        if (Math.abs(dx) > 24) move(-Math.sign(dx))
                    }
                    drag.current = null
                    setOffset(0)
                }}
                onPointerCancel={() => { drag.current = null; setOffset(0) }}
                onPointerLeave={() => { drag.current = null; setOffset(0) }}>
                {scenes.map(({ label }, index) => {
                    const slot = wrap(index - first + 1) - 1
                    return (
                        <button key={label} type='button' aria-pressed={scene === index}
                            tabIndex={slot >= 0 && slot < 3 ? 0 : -1}
                            style={{ transform: `translateX(${slot * 100 + offset * 3}%)` }}
                            onClick={event => { if (!event.detail || !suppressClick.current) onSelect(index) }}
                            className={`absolute inset-y-0 left-0 w-1/3 text-[clamp(11px,3vw,14px)] text-zinc-400 hover:text-white aria-pressed:bg-white/5 aria-pressed:text-white
                                ${offset || slot === 4 || slot === -1 ? '' : 'motion-safe:transition-transform motion-safe:duration-300'}`}>
                            {scene === index && <span className='absolute inset-x-0 top-0 h-0.5 bg-emerald-300/20'>
                                <span className='block h-full origin-left bg-emerald-300' style={{ transform: `scaleX(${progress})` }} />
                            </span>}
                            {label}
                        </button>
                    )
                })}
            </div>
            <button type='button' aria-label='Next examples' title={scenes[wrap(first + 3)].label}
                onClick={() => move(1)}
                className='flex items-center justify-start overflow-hidden bg-linear-to-l from-white/10 to-transparent text-xs text-zinc-300 hover:bg-white/5 hover:text-white'>
                <span className='shrink-0 px-1' style={{ maskImage: 'linear-gradient(to left, transparent, black 95%)' }}>{scenes[wrap(first + 3)].label}</span>
            </button>
        </div>
    )
}
