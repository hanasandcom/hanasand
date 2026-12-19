'use client'

import { Palette } from 'lucide-react'
import { setCookie } from 'hanasand/cookies'
import { useSyncExternalStore } from 'react'
import { nextTheme, normalizeTheme, themes, type Theme } from './palette'

function currentTheme() {
    return normalizeTheme(document.documentElement.dataset.theme)
}

function subscribe(update: () => void) {
    window.addEventListener('hanasand:theme', update)
    return () => window.removeEventListener('hanasand:theme', update)
}

function applyTheme(theme: Theme) {
    const root = document.documentElement
    root.dataset.theme = theme
    root.classList.toggle('dark', theme !== 'light')
    root.classList.toggle('light', theme === 'light')
    setCookie('theme', theme, 365)
    const canvas = getComputedStyle(root).getPropertyValue('--ui-canvas').trim()
    if (canvas) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas)
    window.dispatchEvent(new Event('hanasand:theme'))
}

export function toggleTheme() {
    applyTheme(nextTheme(currentTheme()))
}

export default function ThemeSwitch() {
    const theme = useSyncExternalStore(subscribe, currentTheme, () => 'obsidian' as const)
    return (
        <label data-testid='theme-switch' title={'Theme · ' + theme}
            className={'relative grid size-10 shrink-0 place-items-center rounded-lg border border-ui-border text-ui-muted '
                + 'hover:bg-ui-raised hover:text-ui-text focus-within:ring-2 focus-within:ring-ui-primary'}>
            <Palette aria-hidden size={18} />
            <select aria-label='Theme' value={theme} onChange={event => applyTheme(normalizeTheme(event.target.value))}
                className='absolute inset-0 size-full cursor-pointer opacity-0'>
                {themes.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
        </label>
    )
}
