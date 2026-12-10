import config from '@/config'
import { createWorkbenchSocket } from '@/components/ai/workbench/workbenchSocket'
import { summarizeAudio } from './track-audio-analysis'
import { normalizeTitle, suggestLocalTitle } from './track-title-fallback'

type TrackTitleInput = { audioUrl: string; prompt: string; bpm: number }
export type GeneratedTrackMetadata = {
    title: string | null
    categories: string[]
}

export async function generateTrackTitle(
    { audioUrl, prompt, bpm }: TrackTitleInput,
    allowedCategories: string[] = [],
): Promise<GeneratedTrackMetadata> {
    try {
        const audioSummary = await summarizeAudio(audioUrl)
        const socket = createWorkbenchSocket(`${config.url.api_client_wss}/client/ws/gpt`)
        const conversationId = `music-title-${crypto.randomUUID()}`
        const modelResult = await new Promise<GeneratedTrackMetadata | null>(resolve => {
            const timeout = window.setTimeout(() => finish(null), 12000)
            let settled = false
            function finish(value: GeneratedTrackMetadata | null) {
                if (settled) return
                settled = true
                window.clearTimeout(timeout)
                socket.close()
                resolve(value)
            }
            socket.addEventListener('open', () =>
                socket.send(
                    JSON.stringify({
                        type: 'prompt_request',
                        conversationId,
                        clientName: 'Hanasand Music Title',
                        priority: 'instant',
                        maxTokens: 96,
                        temperature: 0.45,
                        messages: [
                            {
                                role: 'system',
                                content: [
                                    'Name and categorize a generated song. Return only JSON with keys "title" and "categories".',
                                    'The title must be 1 to 3 memorable words, with no punctuation.',
                                    `Choose categories only from: ${allowedCategories.join(', ')}.`,
                                    'Include every category that clearly fits, such as both Game and Instrumental.',
                                    'Use the prompt, tempo, and audio melody and timbre clues.',
                                ].join(' '),
                            },
                            {
                                role: 'user',
                                content: [
                                    `Original music prompt: ${prompt.slice(0, 1200)}`,
                                    `BPM: ${bpm}`,
                                    `Audio-derived melody and texture: ${audioSummary}`,
                                ].join('\n'),
                            },
                        ],
                    }),
                ),
            )
            socket.addEventListener('message', event => {
                try {
                    const message = JSON.parse(String(event.data)) as {
                        type?: string
                        conversationId?: string
                        content?: string
                        error?: string
                    }
                    if (message.conversationId !== conversationId) return
                    if (message.type === 'prompt_complete')
                        finish(normalizeGeneratedMetadata(message.content, allowedCategories))
                    if (message.type === 'prompt_error') finish(null)
                } catch {
                    finish(null)
                }
            })
            socket.addEventListener('error', () => finish(null))
            socket.addEventListener('close', () => {
                if (!settled) finish(null)
            })
        })
        return (
            modelResult || {
                title: suggestLocalTitle(prompt, bpm, audioSummary),
                categories: [],
            }
        )
    } catch {
        return {
            title: suggestLocalTitle(prompt, bpm, 'melody unavailable'),
            categories: [],
        }
    }
}

function normalizeGeneratedMetadata(
    value: string | undefined,
    allowedCategories: string[],
): GeneratedTrackMetadata | null {
    try {
        const parsed = JSON.parse((value || '').replace(/^```(?:json)?\s*|\s*```$/g, '')) as {
            title?: unknown
            categories?: unknown
        }
        const title = typeof parsed.title === 'string' ? normalizeTitle(parsed.title) : null
        if (!title) return null
        const allowed = new Map(
            allowedCategories.map(category => [category.toLocaleLowerCase(), category]),
        )
        const categories = Array.isArray(parsed.categories)
            ? [
                ...new Set(
                    parsed.categories
                        .filter((category): category is string => typeof category === 'string')
                        .map(category => allowed.get(category.trim().toLocaleLowerCase()))
                        .filter((category): category is string => Boolean(category)),
                ),
            ].slice(0, 8)
            : []
        return { title, categories }
    } catch {
        return null
    }
}
