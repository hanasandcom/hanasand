import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'

export function TextThumbnail({ draft, id }: { draft?: File, id: string }) {
    const [snippet, setSnippet] = useState<string>()
    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        setSnippet(undefined)
        async function preview() {
            const limit = 2048
            if (draft) return draft.slice(0, limit).text()
            if (!id) throw Error()
            const response = await fetch(config.url.cdn + '/files/' + encodeURIComponent(id), {
                headers: { Authorization: 'Bearer ' + getCookie('access_token'), id: String(getCookie('id')),
                    Range: 'bytes=0-' + (limit - 1) },
                credentials: 'include', cache: 'no-store', signal,
            })
            if (response.status === 416) return ''
            if (!response.ok || !response.body) throw Error()
            // Stop reading even if the server ignores the range request.
            const reader = response.body.getReader()
            const bytes = new Uint8Array(limit)
            let used = 0
            try {
                while (used < limit) {
                    const { done, value } = await reader.read()
                    if (done) break
                    const chunk = value.subarray(0, limit - used)
                    bytes.set(chunk, used)
                    used += chunk.length
                }
            } finally { void reader.cancel().catch(() => {}) }
            return new TextDecoder().decode(bytes.subarray(0, used))
        }
        void preview().then(text => {
            if (!signal.aborted && !text.includes('\0')) setSnippet(text.trimStart())
        }).catch(() => { /* The full viewer handles unavailable files. */ })
        return () => controller.abort()
    }, [draft, id])
    if (snippet === undefined) return <FileText className='mx-auto text-teal-400' size={22}/>
    return <span aria-hidden className='absolute inset-x-0 top-1.5 block h-[7lh] overflow-hidden px-2 text-left font-mono text-[10px] leading-[13px] text-ui-text'>
        <span className='float-right h-6 w-5'/>
        <span className='whitespace-pre-wrap wrap-anywhere'>{snippet || 'Empty file'}</span>
    </span>
}
