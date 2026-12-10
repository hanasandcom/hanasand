'use client'

import { useState } from 'react'
import { generateTrackTitle } from './generate-track-title'
import useMusicGeneratorStatus from './use-music-generator-status'
import useMusicPreferences from './use-music-preferences'
import type { MusicSection } from './music-navigation'
import type { Track } from './track-row'
import { readApiMessage } from './musicApiMessage'

const initialPrompt = [
    'Calm exploratory game ambience; gentle, sparse fingerpicked acoustic guitar with soft felt piano and a warm airy pad.',
    'Peaceful, curious, spacious, no drums or vocals, no dramatic build, loop-friendly.',
].join(' ')

type Props = {
    categories: string[]
    onRefresh: () => void
    onSectionChange: (section: MusicSection) => void
    onAuthRequired: (required: boolean) => void
}

export default function useMusicGeneration({
    categories,
    onRefresh,
    onSectionChange,
    onAuthRequired,
}: Props) {
    const [prompt, setPrompt] = useState(initialPrompt)
    const [lyrics, setLyrics] = useState('')
    const [lyricsOpen, setLyricsOpen] = useState(false)
    const [optionsOpen, setOptionsOpen] = useState(false)
    const { bpm, setBpm, duration, setDuration, thinking, setThinking } = useMusicPreferences()
    const [status, setStatus] = useState('')
    const [busy, setBusy] = useState<'generate' | 'enhance' | ''>('')
    const [remixSource, setRemixSource] = useState<Track | null>(null)

    const generator = useMusicGeneratorStatus(onAuthRequired)

    async function titleDraft(id: string, sourcePrompt: string, tempo: number) {
        const metadata = await generateTrackTitle(
            {
                audioUrl: `/api/studio/music/audio/drafts/${encodeURIComponent(id)}`,
                prompt: sourcePrompt,
                bpm: tempo,
            },
            categories,
        )
        if (!metadata.title) return
        const response = await fetch(`/api/studio/music/items/drafts/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'rename',
                title: metadata.title,
                categories: metadata.categories,
            }),
        })
        if (response.ok) onRefresh()
    }

    async function generate() {
        if (!prompt.trim() || busy) return
        setBusy('generate')
        setStatus('Starting the local generator…')
        try {
            const response = await fetch('/api/studio/music/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt,
                    lyrics,
                    thinking,
                    bpm,
                    duration,
                    ...(remixSource
                        ? { remixAudio: `${remixSource.bucket}:${remixSource.id}` }
                        : {}),
                }),
            })
            const result = await response.json()
            if (!response.ok)
                throw new Error(readApiMessage(result.error, 'Could not start generation.'))
            setStatus('Queued locally. Your result will be saved to Drafts.')
            await waitForCompletion(result.taskId, onComplete, setStatus)
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Generation failed.')
        } finally {
            setBusy('')
        }
    }

    async function onComplete(itemId: unknown) {
        setStatus('Saved to Drafts.')
        onSectionChange('drafts')
        setRemixSource(null)
        onRefresh()
        if (typeof itemId === 'string') void titleDraft(itemId, prompt, bpm)
    }

    async function enhance() {
        if (!prompt.trim() || busy) return
        setBusy('enhance')
        setStatus('Enhancing caption…')
        try {
            const response = await fetch('/api/studio/music/enhance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt, lyrics }),
            })
            const result = await response.json()
            if (!response.ok)
                throw new Error(readApiMessage(result.error, 'Caption enhancement is unavailable.'))
            if (typeof result.caption === 'string') setPrompt(result.caption)
            if (typeof result.lyrics === 'string') setLyrics(result.lyrics)
            if (Number.isInteger(result.bpm)) setBpm(result.bpm)
            setStatus('Caption enhanced.')
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Caption enhancement failed.')
        } finally {
            setBusy('')
        }
    }

    return {
        prompt,
        setPrompt,
        lyrics,
        setLyrics,
        lyricsOpen,
        setLyricsOpen,
        optionsOpen,
        setOptionsOpen,
        bpm,
        setBpm,
        duration,
        setDuration,
        thinking,
        setThinking,
        status,
        busy,
        generatorReady: generator.ready,
        generatorMessage: generator.message,
        remixSource,
        setRemixSource,
        generate,
        enhance,
    }
}

async function waitForCompletion(
    taskId: unknown,
    onComplete: (itemId: unknown) => Promise<void>,
    onProgress: (status: string) => void,
) {
    const started = Date.now()
    while (Date.now() - started < 20 * 60_000) {
        await new Promise(resolve => setTimeout(resolve, 3000))
        const poll = await fetch(
            `/api/studio/music/generate/${encodeURIComponent(String(taskId))}`,
            { cache: 'no-store' },
        )
        const state = await poll.json()
        if (state.status === 'complete') return onComplete(state.itemId)
        if (!poll.ok || state.status === 'failed')
            throw new Error(state.error || 'Generation failed.')
        onProgress(
            typeof state.progress === 'string' && state.progress
                ? state.progress
                : 'Generating…',
        )
    }
    throw new Error('Generation is still running. Check Drafts again in a moment.')
}

