export const themes = ['obsidian', 'graphite', 'light'] as const
export type Theme = typeof themes[number]

export function normalizeTheme(value?: string | null): Theme {
    return value === 'light' || value === 'graphite' ? value : 'obsidian'
}

export function nextTheme(value?: string) {
    return themes[(themes.indexOf(normalizeTheme(value)) + 1) % themes.length]
}

// These surfaces also render before the application stylesheet is available.
export const themeSurfaces = {
    obsidian: ['#0b0c0b', '#121311', '#444640', '#f1f3ee', 'rgba(241,243,238,0.72)'],
    graphite: ['#101112', '#17181a', '#45484e', '#f3f5f8', 'rgba(243,245,248,0.72)'],
    light: ['#e3e5e7', '#e9ebed', '#c5c8cc', '#24262a', 'rgba(36,38,42,0.72)'],
} as const
