import { LoaderCircle, X } from 'lucide-react'

import type { AttachmentProgressState } from '../workbench/attachmentReaders'

function description(progress: AttachmentProgressState) {
    if (progress.stage === 'uploading') return {
        label: `Uploading ${prettyBytes(progress.loadedBytes)} / ${prettyBytes(progress.totalBytes)}`,
        percent: progress.totalBytes ? 100 * progress.loadedBytes / progress.totalBytes : 0,
    }
    if (progress.stage === 'transcribing') return {
        label: `Transcribing ${clock(progress.elapsed)} / ${clock(progress.duration)}`,
        percent: progress.duration ? 100 * progress.elapsed / progress.duration : 0,
    }
    return { label: progress.stage === 'decoding' ? 'Decoding audio' : 'Preparing attachments' }
}

function clock(seconds: number) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export function AttachmentProgress({ progress, cancel }: {
    progress: AttachmentProgressState, cancel?: () => void,
}) {
    const { label, percent } = description(progress)
    return <span role='status' aria-live='polite' className='inline-flex items-center gap-2 px-1 text-[11px] text-ui-muted'>
        <LoaderCircle className='size-3 animate-spin'/>
        <span>{label}</span>
        {percent !== undefined && <span aria-hidden className='h-1 w-20 overflow-hidden rounded-full bg-ui-muted/20'>
            <span className='block h-full rounded-full bg-ui-primary transition-[width]' style={{ width: `${percent}%` }}/>
        </span>}
        <button type='button' onClick={cancel} aria-label={progress.stage === 'uploading' ? 'Cancel upload' : 'Cancel preparation'}
            className='grid size-5 place-items-center rounded-full hover:bg-ui-muted/15 hover:text-ui-text'>
            <X size={13}/>
        </button>
    </span>
}

function prettyBytes(bytes: number) {
    return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
