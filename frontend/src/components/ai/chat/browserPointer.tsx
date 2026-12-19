import { useId } from 'react'
import type { BrowserPage } from '../workbench/liveBrowser'

type Pointer = NonNullable<BrowserPage['cursor']>
type Props = { cursor: Pointer, frame: NonNullable<BrowserPage['frame']>, expanded: boolean, timestamp: number }

export function BrowserPointer({ cursor, frame, expanded, timestamp }: Props) {
    const gradient = useId()
    return <span role='img' aria-label={cursor.source === 'ai' ? 'AI pointer' : 'User pointer'}
        className='pointer-events-none absolute size-0 motion-safe:transition-[left,top] motion-safe:duration-100 motion-safe:ease-linear'
        style={{ left: cursor.x / frame.width * 100 + '%', top: cursor.y / frame.height * 100 + '%' }}>
        <span className='absolute -left-7 -top-6 size-[72px] rounded-full'
            style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--pointer-glow) 32%, transparent), '
                + 'color-mix(in srgb, var(--pointer-glow) 11%, transparent) 45%, transparent 71%)' }} />
        {cursor.clicked && <span key={timestamp}
            className={'absolute -left-2 -top-2 size-4 rounded-full border border-(--pointer-edge) shadow-[0_0_8px_var(--pointer-glow)] '
                + 'motion-safe:animate-[ping_440ms_ease-out_1_forwards]'} />}
        <svg aria-hidden='true' width={expanded ? 24 : 20} height={expanded ? 26 : 22} viewBox='0 0 24 26'
            className='absolute -left-[2px] -top-[2px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]'>
            <defs>
                <linearGradient id={gradient} x1='0' y1='0' x2='0.45' y2='1'>
                    <stop stopColor='var(--pointer-start)' />
                    <stop offset='1' stopColor='var(--pointer-end)' />
                </linearGradient>
            </defs>
            <path fill={'url(#' + gradient + ')'} stroke='var(--pointer-edge)' strokeWidth='1.4' strokeLinejoin='round'
                d='M2 3 Q1 0.7 3.5 1.6 L21 9.2 Q23.6 10.4 20.8 11.7 L13 14.6 L9.7 23 Q8.6 25.5 7.6 22.8 Z' />
        </svg>
    </span>
}
