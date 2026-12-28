import { LoaderCircle, X } from 'lucide-react'

export function AttachmentProgress({ progress, cancel }: {
    progress: { loadedBytes: number, totalBytes: number }, cancel?: () => void,
}) {
    const percent = progress.totalBytes ? 100 * progress.loadedBytes / progress.totalBytes : 0
    return <span role='status' aria-live='polite' className='inline-flex items-center gap-2 px-1 text-[11px] text-ui-muted'>
        <LoaderCircle className='size-3 animate-spin'/>
        <span>Uploading {prettyBytes(progress.loadedBytes)} / {prettyBytes(progress.totalBytes)}</span>
        <span aria-hidden className='h-1 w-20 overflow-hidden rounded-full bg-ui-muted/20'>
            <span className='block h-full rounded-full bg-ui-primary transition-[width]' style={{ width: `${percent}%` }}/>
        </span>
        <button type='button' onClick={cancel} aria-label='Cancel upload'
            className='grid size-5 place-items-center rounded-full hover:bg-ui-muted/15 hover:text-ui-text'>
            <X size={13}/>
        </button>
    </span>
}

function prettyBytes(bytes: number) {
    return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
