'use client'

import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { drawGlb } from './glbPreview'

type Props = { slug: string; label: string; concept?: string }

export default function EnemyStructurePreview({ slug, label, concept }: Props) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const [moved, setMoved] = useState(false)
    const [error, setError] = useState('')
    const [view, setView] = useState<'3d' | '2d'>('3d')

    useEffect(() => {
        let disposed = false
        let cleanup = () => {}
        setError('')
        setMoved(false)
        const ready = (reset: () => void, dispose: () => void) => {
            if (disposed) dispose()
            else {
                resetView.current = reset
                cleanup = dispose
            }
        }
        if (view === '3d' && canvas.current) {
            void drawGlb(
                canvas.current,
                `/enemy-structures/${slug}.glb`,
                () => disposed,
                setMoved,
                () => {},
                ready,
                undefined,
                false,
            ).catch(() => {
                if (!disposed) setError('This structure model could not be loaded.')
            })
        }
        return () => {
            disposed = true
            cleanup()
            resetView.current = null
        }
    }, [slug, view])

    return (
        <div className='overflow-hidden rounded-lg border border-ui-border bg-[#202b39]'>
            <div
                role='group'
                aria-label={`${label} artwork view`}
                className='flex justify-end gap-1 border-b border-white/10 px-3 py-2'
            >
                <button
                    type='button'
                    aria-pressed={view === '3d'}
                    onClick={() => setView('3d')}
                    className={[
                        'rounded px-3 py-1 text-xs font-semibold',
                        view === '3d'
                            ? 'bg-white text-slate-900'
                            : 'text-white/80 hover:bg-white/10',
                    ].join(' ')}
                >
                    3D model
                </button>
                <button
                    type='button'
                    aria-pressed={view === '2d'}
                    onClick={() => setView('2d')}
                    className={[
                        'rounded px-3 py-1 text-xs font-semibold',
                        view === '2d'
                            ? 'bg-white text-slate-900'
                            : 'text-white/80 hover:bg-white/10',
                    ].join(' ')}
                >
                    2D concept
                </button>
            </div>
            {view === '2d' ? (
                concept ? (
                    <div className='relative aspect-48/31 w-full'>
                        <Image
                            src={concept}
                            alt={`${label} 2D concept art`}
                            fill
                            sizes='(max-width: 768px) 100vw, 900px'
                            className='object-contain'
                        />
                    </div>
                ) : (
                    <div className='grid aspect-48/31 place-items-center text-sm text-white/75'>
                        Concept art is being prepared for this structure.
                    </div>
                )
            ) : (
                <div className='relative'>
                    <canvas
                        ref={canvas}
                        width={960}
                        height={620}
                        aria-label={`${label} 3D model; drag to rotate and scroll to zoom`}
                        className='block aspect-48/31 w-full cursor-grab touch-none active:cursor-grabbing'
                    />
                    <span className='absolute left-3 top-3 rounded bg-black/35 px-2 py-1 text-xs text-white/80'>
                        Drag to rotate · Scroll to zoom
                    </span>
                    {moved && (
                        <button
                            type='button'
                            onClick={() => resetView.current?.()}
                            aria-label={`Reset ${label} view`}
                            title='Reset view'
                            className={[
                                'absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-md',
                                'border border-white/30 bg-black/35 text-white hover:bg-white/10',
                            ].join(' ')}
                        >
                            <RotateCcw aria-hidden='true' className='h-4 w-4' />
                        </button>
                    )}
                    {error && (
                        <p
                            role='alert'
                            className='absolute inset-x-3 bottom-3 rounded bg-black/65 px-3 py-2 text-sm text-red-200'
                        >
                            {error}
                        </p>
                    )}
                </div>
            )}
        </div>
    )
}
