'use client'

import { useEffect, useRef } from 'react'
import { ArrowDown, Image, RefreshCw, X } from 'lucide-react'

type Props = {
    provider: 'hanasand' | 'chatgpt';
    priority: 'now' | 'next';
    files: FileList | null;
    onPriorityChange: (value: 'now' | 'next') => void;
    onFilesChange: (files: FileList | null) => void;
    onRefresh: () => void;
}

export default function ChatComposerQueueTools(props: Props) {
    const fileInput = useRef<HTMLInputElement>(null)
    useEffect(() => {
        if (!props.files && fileInput.current) fileInput.current.value = ''
    }, [props.files])

    if (props.provider !== 'chatgpt') return null
    return (
        <>
            <button
                type='button'
                onClick={() => fileInput.current?.click()}
                aria-label='Attach images'
                title='Attach images'
                className={roundButton}
            >
                <Image className='h-4 w-4' />
            </button>
            <input
                ref={fileInput}
                type='file'
                accept='image/*'
                multiple
                onChange={(event) => props.onFilesChange(event.target.files)}
                className='sr-only'
            />
            {props.files?.length
                ? (
                    <span className='inline-flex items-center gap-1 rounded-full bg-ui-raised px-2.5 py-1 text-xs text-ui-muted'>
                        {props.files.length} image{props.files.length === 1 ? '' : 's'}
                        <button
                            type='button'
                            aria-label='Remove attached images'
                            onClick={() => props.onFilesChange(null)}
                        >
                            <X className='h-3.5 w-3.5' />
                        </button>
                    </span>
                )
                : null}
            <button
                type='button'
                aria-pressed={props.priority === 'next'}
                onClick={() => props.onPriorityChange('next')}
                className={props.priority === 'next' ? selectedButton : plainButton}
            >
                Queue
            </button>
            <button
                type='button'
                aria-pressed={props.priority === 'now'}
                onClick={() => props.onPriorityChange('now')}
                className={props.priority === 'now' ? selectedButton : plainButton}
            >
                <ArrowDown className='h-3.5 w-3.5' />
                Now
            </button>
            <button
                type='button'
                aria-label='Refresh ChatGPT activity'
                title='Refresh activity'
                onClick={props.onRefresh}
                className={roundButton}
            >
                <RefreshCw className='h-4 w-4' />
            </button>
        </>
    )
}

const roundButton =
    'grid h-9 w-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'
const plainButton = [
    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium',
    'text-ui-muted transition hover:bg-ui-raised hover:text-ui-text',
].join(' ')
const selectedButton =
    'inline-flex h-8 items-center gap-1.5 rounded-full bg-ui-raised px-3 text-xs font-semibold text-ui-text'
