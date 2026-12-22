type Tone = 'neutral' | 'positive' | 'warning' | 'negative'
export type Datum = { label: string, value?: number, detail?: string, tone?: Tone }
export type Section = {
    type: 'metrics' | 'bars' | 'line' | 'steps' | 'table'
    title?: string
    unit?: string
    items: Datum[]
}
type Card = { version: 1, subtitle?: string, sections: Section[] }

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value)
        && Object.keys(value).every(key => keys.includes(key))
}

function plain(value: unknown, limit: number): value is string {
    return typeof value === 'string' && value.length <= limit && !!value.trim()
        && !/[<>\x60\p{Cc}\p{Cf}]|(?:[a-z][\w+.-]*:\/\/|javascript:|data:|mailto:|www\.|\b[\w-]+\.[a-z]{2,}\b|\]\s*\()/iu.test(value)
}

export function validCard(value: unknown): value is AIArtifact & { data: Card } {
    if (!fields(value, ['kind', 'title', 'data']) || value.kind !== 'visualization' || !plain(value.title, 120)) return false
    const data = value.data
    if (!fields(data, ['version', 'subtitle', 'sections']) || data.version !== 1
        || ('subtitle' in data && !plain(data.subtitle, 240))
        || !Array.isArray(data.sections) || !data.sections.length || data.sections.length > 6) return false
    let count = 0
    for (const section of data.sections) {
        if (!fields(section, ['type', 'title', 'unit', 'items']) || typeof section.type !== 'string'
            || !['metrics', 'bars', 'line', 'steps', 'table'].includes(section.type)
            || ('title' in section && !plain(section.title, 96)) || ('unit' in section && !plain(section.unit, 16))
            || !Array.isArray(section.items) || !section.items.length || section.items.length > 24) return false
        for (const item of section.items) {
            if (++count > 64 || !fields(item, ['label', 'value', 'tone', 'detail']) || !plain(item.label, 96)
                || ('detail' in item && !plain(item.detail, 240))
                || ('tone' in item && (typeof item.tone !== 'string'
                    || !['neutral', 'positive', 'warning', 'negative'].includes(item.tone)))) return false
            if ('value' in item || ['metrics', 'bars', 'line'].includes(section.type)) {
                if (typeof item.value !== 'number' || !Number.isFinite(item.value) || Math.abs(item.value) > 1e12) return false
            }
        }
    }
    return true
}

export function chartScale(items: Datum[]) {
    const values = items.map(item => item.value ?? 0)
    const low = Math.min(0, ...values)
    const high = Math.max(0, ...values)
    const percent = (v: number) => (v - low) / (high - low || 1) * 100
    return { zero: percent(0), points: values.map(percent) }
}

export function repeatsCardTitle(content: string, artifacts: AIArtifact[]) {
    return artifacts.some(item => item.kind === 'visualization' && item.title === content.trim() && validCard(item))
}
