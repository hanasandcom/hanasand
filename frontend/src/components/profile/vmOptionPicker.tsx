'use client'

import { Check, ChevronDown, Info, Search } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

export type VmPickerOption = { id: string; label: string; description?: string }

const menuClassName = 'fixed z-[100] grid overflow-hidden rounded-2xl border border-ui-border bg-ui-panel p-2 ' +
    'shadow-2xl shadow-black/35 ring-1 ring-white/10'
const searchClassName = 'h-10 w-full rounded-xl border border-ui-border bg-ui-raised pl-9 pr-3 text-sm ' +
    'text-ui-text outline-none placeholder:text-ui-muted focus:border-ui-primary focus:ring-2 focus:ring-ui-primary/15'
const triggerClassName = 'flex h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border ' +
    'border-ui-border bg-ui-raised pl-3 pr-4 text-left text-sm text-ui-text outline-none transition ' +
    'hover:border-ui-primary/40 focus-visible:border-ui-primary focus-visible:ring-2 ' +
    'focus-visible:ring-ui-primary/15 disabled:opacity-50'
const optionClassName = (showDetails: boolean, selected: boolean) => [
    'group flex', showDetails ? 'min-h-14' : 'min-h-11',
    'items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary',
    selected ? 'border-ui-primary/30 bg-ui-primary/10' : 'border-transparent text-ui-text hover:border-ui-border hover:bg-ui-raised',
].join(' ')
const indicatorClassName = (selected: boolean) => [
    'grid h-6 w-6 shrink-0 place-items-center rounded-full border',
    selected ? 'border-ui-primary bg-ui-primary text-ui-on-primary'
        : 'border-ui-border bg-ui-raised text-transparent group-hover:text-ui-muted',
].join(' ')

export default function VmOptionPicker({
    value, onChange, disabled, label, menuLabel, toggleDescriptions = false,
    searchable = false, columns = 1, wide = false, options, description,
}: {
    value: string
    onChange: (value: string) => void
    disabled: boolean
    label: string
    menuLabel: string
    toggleDescriptions?: boolean
    searchable?: boolean
    columns?: 1 | 2
    wide?: boolean
    options: ReadonlyArray<VmPickerOption>
    description?: (option: VmPickerOption) => string
}) {
    const root = useRef<HTMLDivElement>(null)
    const trigger = useRef<HTMLButtonElement>(null)
    const menu = useRef<HTMLDivElement>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
    const listboxId = useId()
    const [open, setOpen] = useState(false)
    const [details, setDetails] = useState(false)
    const [query, setQuery] = useState('')
    const [menuStyle, setMenuStyle] = useState<React.CSSProperties>()
    const showDetails = !toggleDescriptions || details
    const selected = value ? options.find(option => option.id === value) || options[0] : undefined
    const visibleOptions = searchable && query.trim()
        ? options.filter(option => `${option.label} ${option.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
        : options

    useEffect(() => {
        if (!open) return
        const closeOutside = (event: PointerEvent) => {
            const target = event.target as Node
            if (!root.current?.contains(target) && !menu.current?.contains(target)) { setOpen(false); setQuery('') }
        }
        document.addEventListener('pointerdown', closeOutside)
        return () => document.removeEventListener('pointerdown', closeOutside)
    }, [open])

    useLayoutEffect(() => {
        if (!open) { setMenuStyle(undefined); return }
        const positionMenu = () => {
            const rect = trigger.current?.getBoundingClientRect()
            if (!rect) return
            const gap = 8
            const above = Math.max(0, rect.top - gap)
            const below = Math.max(0, window.innerHeight - rect.bottom - gap)
            const opensAbove = below < 360 && above > below
            const available = opensAbove ? above : below
            const maxHeight = Math.max(180, Math.min(window.innerHeight * 0.9, 704, available))
            const width = wide ? Math.min(400, window.innerWidth - 16) : rect.width
            setMenuStyle({
                left: wide ? Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) : rect.left,
                top: opensAbove ? rect.top - gap - maxHeight : rect.bottom + gap,
                width,
                maxHeight,
            })
        }
        positionMenu()
        window.addEventListener('resize', positionMenu)
        document.addEventListener('scroll', positionMenu, true)
        return () => {
            window.removeEventListener('resize', positionMenu)
            document.removeEventListener('scroll', positionMenu, true)
        }
    }, [open])

    useEffect(() => {
        if (!open) return
        if (searchable) searchInput.current?.focus()
        else optionRefs.current[Math.max(0, visibleOptions.findIndex(option => option.id === value))]?.focus()
    }, [open, options, searchable, value, visibleOptions])

    function moveFocus(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
        const next = event.key === 'ArrowDown' ? (index + 1) % visibleOptions.length
            : event.key === 'ArrowUp' ? (index - 1 + visibleOptions.length) % visibleOptions.length
                : event.key === 'Home' ? 0
                    : event.key === 'End' ? visibleOptions.length - 1 : -1
        if (event.key === 'Escape') { event.preventDefault(); setOpen(false); setQuery(''); trigger.current?.focus() }
        if (next >= 0) { event.preventDefault(); optionRefs.current[next]?.focus() }
    }

    return <div ref={root} className='relative grid min-w-0 gap-1 text-sm text-ui-muted'>
        <span>{label}</span>
        <button ref={trigger} type='button' role='combobox' aria-label={label} aria-haspopup='listbox'
            aria-expanded={open} aria-controls={listboxId} disabled={disabled}
            onClick={() => { if (!open) setQuery(''); setOpen(current => !current) }} onKeyDown={event => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setQuery(''); setOpen(true) }
                else if (event.key === 'Escape') { setOpen(false); setQuery('') }
            }} className={triggerClassName}>
            <span className={toggleDescriptions ? 'truncate pr-7' : 'truncate'}>{selected?.label || label}</span>
            <ChevronDown aria-hidden='true' className={`h-4 w-4 shrink-0 text-ui-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {toggleDescriptions && <button type='button' aria-label={`Show ${label.toLowerCase()} descriptions`} aria-pressed={details}
            disabled={disabled} onClick={() => { setDetails(current => !current); setQuery(''); setOpen(true) }}
            onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus() } }}
            className='absolute bottom-1 right-9 grid size-9 place-items-center rounded-lg text-ui-muted hover:text-ui-text aria-pressed:text-ui-primary disabled:opacity-50'>
            <Info aria-hidden='true' className='size-4' />
        </button>}
        {open && menuStyle && createPortal(<div ref={menu} style={menuStyle} className={menuClassName}>
            {!toggleDescriptions && <p className='px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ui-muted'>{`Choose ${menuLabel.toLowerCase()}`}</p>}
            {searchable && <label className='relative mb-2 block'>
                <Search aria-hidden='true' className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ui-muted' />
                <input ref={searchInput} type='search' aria-label={`Search ${menuLabel.toLowerCase()}`}
                    placeholder={`Search ${menuLabel.toLowerCase()}`} value={query}
                    onChange={event => setQuery(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'ArrowDown' && visibleOptions.length) {
                            event.preventDefault(); optionRefs.current[0]?.focus()
                        }
                        if (event.key === 'Escape') {
                            event.preventDefault(); setOpen(false); setQuery(''); trigger.current?.focus()
                        }
                    }}
                    className={searchClassName} />
            </label>}
            <div id={listboxId} role='listbox' aria-label={menuLabel}
                className={`grid min-h-0 gap-0.5 overflow-y-auto overscroll-contain ${columns === 2 ? 'grid-cols-2' : ''}`}>
                {visibleOptions.map((option, index) => <button key={option.id}
                    ref={element => { optionRefs.current[index] = element }} type='button' role='option'
                    aria-selected={value === option.id} tabIndex={-1}
                    onClick={() => { onChange(option.id); setOpen(false); setQuery(''); trigger.current?.focus() }}
                    onKeyDown={event => moveFocus(event, index)}
                    className={optionClassName(showDetails, value === option.id)}>
                    <span className='grid gap-0.5'>
                        <span className={`text-sm font-medium ${value === option.id ? 'text-ui-primary' : 'text-ui-text'}`}>
                            {option.label}
                        </span>
                        {showDetails && <span className='text-xs text-ui-muted'>{description?.(option) ?? option.description}</span>}
                    </span>
                    <span aria-hidden='true' className={indicatorClassName(value === option.id)}>
                        {value === option.id && <Check className='h-3.5 w-3.5' />}
                    </span>
                </button>)}
                {visibleOptions.length === 0 && <p className='px-3 py-4 text-sm text-ui-muted'>No matching operating systems.</p>}
            </div>
        </div>, root.current?.closest('dialog') || document.body)}
    </div>
}
