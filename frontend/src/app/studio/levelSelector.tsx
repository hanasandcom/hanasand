'use client'

import { useEffect, useRef, useState } from 'react'

type Variant = { level: number, mesh: string, triangles: number, fallback_mesh?: string }

export default function LevelSelector({ variants, level, onSelect, hasArtwork = false, label = 'Building level' }: { variants: Variant[], level: number, onSelect: (level: number) => void, hasArtwork?: boolean, label?: string }) {
    const [input, setInput] = useState(String(level))
    const [editing, setEditing] = useState(false)
    const cancelled = useRef(false)
    const listRef = useRef<HTMLDivElement>(null)
    const levels = [...new Set([...Array.from({ length: 10 }, (_, index) => index + 1), ...variants.map(variant => variant.level)])].sort((a, b) => a - b)
    useEffect(() => { setInput(String(level)); setEditing(false) }, [level])
    useEffect(() => {
        const list = listRef.current
        if (!list) return
        const centerSelection = () => {
            const selected = list.querySelector<HTMLElement>('[aria-pressed="true"]')
            if (!selected) return
            const listBounds = list.getBoundingClientRect()
            const selectedBounds = selected.getBoundingClientRect()
            list.scrollTop += selectedBounds.top - listBounds.top - (listBounds.height - selectedBounds.height) / 2
        }
        centerSelection()
        const observer = new ResizeObserver(centerSelection)
        observer.observe(list)
        return () => observer.disconnect()
    }, [level])
    function finishInput() {
        setEditing(false)
        if (cancelled.current) { cancelled.current = false; setInput(String(level)); return }
        const value = Number(input)
        if (/^\d+$/.test(input) && levels.includes(value) && (hasArtwork || variants.some(variant => variant.level === value))) onSelect(value)
        setInput(String(level))
    }
    return <div ref={listRef} role='group' aria-label={label} className='flex h-full w-(--preview-control-size) flex-col gap-1 overflow-y-auto rounded-md bg-black/30 backdrop-blur-sm text-white ring-1 ring-inset ring-white/30 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
        {levels.map(value => editing && value === level
            ? <input key={value} autoFocus type='text' inputMode='numeric' pattern='[0-9]*' aria-label='Go to level' value={input} onChange={event => setInput(event.target.value.replace(/\D/g, ''))} onBlur={finishInput} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { cancelled.current = true; event.currentTarget.blur() } }} className='h-(--preview-control-size) w-full shrink-0 rounded border border-white/40 bg-transparent px-1 text-center text-sm font-semibold text-white caret-white focus:border-white focus:outline-none' />
            : <button key={value} type='button' disabled={!hasArtwork && !variants.some(variant => variant.level === value)} aria-label={`${value === 0 ? 'Ruins' : `Level ${value}`}${!hasArtwork && !variants.some(variant => variant.level === value) ? ' unavailable' : ''}`} aria-pressed={level === value} title={level === value ? 'Double-click to enter a level' : undefined} onClick={() => onSelect(value)} onDoubleClick={() => { if (value === level) { setInput(''); setEditing(true) } }} onKeyDown={event => { if (value === level && event.key === 'Enter') { event.preventDefault(); setInput(''); setEditing(true) } }} className={`h-(--preview-control-size) w-full shrink-0 rounded text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-35 ${level === value ? 'bg-white text-neutral-900' : 'hover:bg-white/15'}`}>
                {value}
            </button>)}
    </div>
}
