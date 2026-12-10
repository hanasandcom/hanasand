export function suggestLocalTitle(prompt: string, bpm: number, melody: string) {
    const text = prompt.toLowerCase()
    const mood = text.match(
        /\b(calm|peaceful|quiet|gentle|dreamy|bright|hopeful|mysterious|dark|playful|soothing|curious|warm|melancholic)\b/,
    )?.[1]
    const scene = text.match(
        /\b(coast|coastal|ocean|forest|woods|mountain|desert|meadow|river|rain|night|dawn|journey|exploratory|exploration|adventure)\b/,
    )?.[1]
    const tone =
        mood === 'peaceful' || mood === 'quiet' || mood === 'calm'
            ? 'Still'
            : mood === 'gentle' || mood === 'soothing'
                ? 'Soft'
                : mood === 'mysterious' || mood === 'dark'
                    ? 'Hidden'
                    : mood === 'bright' || mood === 'hopeful'
                        ? 'Golden'
                        : mood === 'dreamy'
                            ? 'Drifting'
                            : mood === 'curious'
                                ? 'Wanderer'
                                : 'Ambient'
    const place = scene?.replace(
        /^(coastal|woods|exploratory|exploration|adventure)$/i,
        value =>
            ({
                coastal: 'Shore',
                woods: 'Forest',
                exploratory: 'Path',
                exploration: 'Path',
                adventure: 'Journey',
            })[value] || value,
    )
    if (place) return `${tone} ${place[0].toUpperCase()}${place.slice(1)}`
    const pitchHint = melody.match(/notes across the track: ([A-G♯ →0-9]+)/)?.[1]?.split(' → ')[0]
    return pitchHint
        ? `${tone} ${pitchHint}`
        : bpm < 85
            ? 'Slow Lantern'
            : bpm > 125
                ? 'Bright Current'
                : 'Quiet Journey'
}

export function normalizeTitle(value?: string) {
    const title = value
        ?.trim()
        .replace(/^["'`\s]+|["'`\s]+$/g, '')
        .replace(/[.!?]+$/, '')
        .replace(/\s+/g, ' ')
    if (!title || title.length > 80 || title.split(' ').length > 3 || /\n|https?:|```/.test(title))
        return null
    return title
}
