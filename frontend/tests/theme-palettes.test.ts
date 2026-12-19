import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { nextTheme, normalizeTheme, themes } from '../src/components/theme/palette'

test('legacy dark and unknown preferences resolve to Obsidian, and search cycles all three themes', () => {
    expect([undefined, 'dark', 'system', 'invalid'].map(normalizeTheme)).toEqual(Array(4).fill('obsidian'))
    expect(themes.map(normalizeTheme)).toEqual(['obsidian', 'graphite', 'light'])
    expect(themes.map(nextTheme)).toEqual(['graphite', 'light', 'obsidian'])
})

test('all three web palettes include the native canvas, text and illuminated pointer colors', () => {
    const css = readFileSync(new URL('../src/app/global-styles/palettes.css', import.meta.url), 'utf8')
    const expected = {
        obsidian: ['#0b0c0b', '#f1f3ee', '#494947', '#171719', '#fffaf0', '#ffefce'],
        graphite: ['#101112', '#f3f5f8', '#505967', '#171b23', '#f3f5f8', '#c7deff'],
        light: ['#e3e5e7', '#24262a', '#ffffff', '#e3e5e7', '#24262a', '#fff4d6'],
    }
    const keys = ['ui-canvas', 'ui-text', 'pointer-start', 'pointer-end', 'pointer-edge', 'pointer-glow']
    for (const theme of themes) {
        const rule = css.split('html[data-theme="' + theme + '"] {')[1].split('}')[0]
        keys.forEach((key, index) => expect(rule).toContain('--' + key + ': ' + expected[theme][index] + ';'))
    }
})
