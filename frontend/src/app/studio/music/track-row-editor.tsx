'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Track } from './track-row'

type Props = {
    track: Track
    categories: string[]
    onCancel: () => void
    onSave: (title: string, prompt: string, categories: string[]) => Promise<boolean>
}

export default function TrackRowEditor({ track, categories, onCancel, onSave }: Props) {
    const [title, setTitle] = useState(track.title)
    const [prompt, setPrompt] = useState(track.prompt)
    const [selected, setSelected] = useState(track.categories || [])
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)

    async function save() {
        setSaving(true)
        setError('')
        if (await onSave(title, prompt, selected)) onCancel()
        else setError('Draft could not be saved. Please try again.')
        setSaving(false)
    }

    return (
        <div className='grid gap-2'>
            <input
                aria-label='Draft title'
                value={title}
                onChange={event => setTitle(event.target.value)}
                maxLength={80}
                className='w-full rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-text outline-none'
            />
            <textarea
                aria-label='Generation prompt'
                value={prompt}
                onChange={event => setPrompt(event.target.value)}
                rows={4}
                maxLength={4000}
                className={[
                    'w-full resize-y rounded-lg border border-ui-border bg-ui-canvas',
                    'px-3 py-2 text-xs leading-5 text-ui-text outline-none',
                ].join(' ')}
            />
            <div className='flex flex-wrap gap-1.5'>
                {categories.map(category => (
                    <label
                        key={category}
                        className={[
                            'inline-flex items-center gap-1.5 rounded-full border',
                            'border-ui-border px-2 py-1 text-[11px] text-ui-muted',
                        ].join(' ')}
                    >
                        <input
                            type='checkbox'
                            checked={selected.includes(category)}
                            onChange={() =>
                                setSelected(previous =>
                                    previous.includes(category)
                                        ? previous.filter(item => item !== category)
                                        : [...previous, category],
                                )
                            }
                        />
                        {category}
                    </label>
                ))}
            </div>
            {error ? (
                <p role='alert' className='text-xs text-ui-danger'>
                    {error}
                </p>
            ) : null}
            <div className='flex justify-end gap-2'>
                <button
                    type='button'
                    disabled={saving}
                    onClick={onCancel}
                    className='rounded-lg px-3 py-1.5 text-xs text-ui-muted hover:bg-ui-raised'
                >
                    Cancel
                </button>
                <button
                    type='button'
                    disabled={saving || !title.trim()}
                    onClick={() => void save()}
                    className={[
                        'inline-flex items-center gap-1.5 rounded-lg bg-ui-primary',
                        'px-3 py-1.5 text-xs font-semibold text-ui-on-primary disabled:opacity-50',
                    ].join(' ')}
                >
                    {saving ? 'Saving…' : <><Check className='h-3.5 w-3.5' />Save</>}
                </button>
            </div>
        </div>
    )
}
