import { isRecord } from '@/utils/isRecord'
import { countries } from './intelligence/summary'

export function disclosed(value: unknown) {
    if (typeof value !== 'string') return ''
    return /^(not disclosed.*|undisclosed|unknown|n\/a|—|-|of operation|would risk inaccuracy.*)$/i.test(value.trim()) ? '' : value.trim()
}

// Only accept complete metadata fields. A company name or a domain suffix is not evidence of location.
export function reportMetadata(item: Record<string, unknown>) {
    const impact = isRecord(item.impact) ? item.impact : {}
    let size = disclosed(item.claimedDataSize) || disclosed(impact.stolenVolume)
    let country = disclosed(item.country)
    const summary = typeof item.summary === 'string' ? item.summary : ''
    const description = summary.match(/"description"\s*:\s*"([^"\\]{1,500})"/)?.[1]
    for (const part of description?.split('·').slice(1) ?? []) {
        const field = part.trim()
        if (!size && /^\d+(?:[.,]\d+)?\s*[KMGTPE]i?B$/i.test(field)) size = field
        if (!country && field.length > 2) country = countries.get(field.toLowerCase()) || ''
    }
    return { country: country || 'Not disclosed by TA', claimedDataSize: size || 'Not disclosed by TA' }
}
