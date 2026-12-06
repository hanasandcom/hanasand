'use client'

import { useState } from 'react'

export default function ArtworkPreview({ src, alt, transparent = false }: { src: string, alt: string, transparent?: boolean }) {
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
    return <div className={`absolute inset-0 ${transparent ? '' : 'bg-slate-900'}`}>
        {status !== 'ready' && <div role='status' className='grid h-full place-items-center text-sm text-white'>{status === 'error' ? 'Artwork could not be loaded.' : 'Loading artwork…'}</div>}
        <img src={src} alt={alt} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} className={`absolute inset-0 h-full w-full object-contain ${status === 'ready' ? '' : 'invisible'}`} />
    </div>
}
