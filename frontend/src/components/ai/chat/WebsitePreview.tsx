import { useEffect, useState } from 'react'

const policy = [
    'default-src \'none\'', 'script-src \'unsafe-inline\'', 'style-src \'unsafe-inline\'',
    'img-src data: blob:', 'font-src data:', 'form-action \'none\'', 'base-uri \'none\'',
].join('; ')
const head = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">`

export function pageFile(code: string, language?: string) {
    const lang = language?.toLowerCase()
    if (lang === 'html' && /<html[\s>]/i.test(code) && /<\/html>\s*$/i.test(code)) return 'index.html'
    if (lang && /^(jsx|tsx|js|javascript|typescript|ts)$/.test(lang) && /\bexport\s+default\b/.test(code)
        && /<[A-Za-z>]/.test(code)) return lang.startsWith('t') ? 'page.tsx' : 'page.jsx'
}

let runtimePromise: Promise<string> | undefined
async function loadRuntime() {
    const response = await fetch('/chat-preview.js')
    if (!response.ok) throw new Error('Preview runtime unavailable')
    return (await response.text()).replace(/<\/script/gi, '<\\/script')
}

export function warmPreview() {
    return runtimePromise ??= loadRuntime().catch(error => {
        runtimePromise = undefined
        throw error
    })
}

async function reactDocument(code: string) {
    const runtime = await warmPreview()
    const source = JSON.stringify(code).replaceAll('<', '\\u003c')
    return head + '<style>body{margin:0;font-family:system-ui}*{box-sizing:border-box}</style>' +
        '<div id="app"></div><script id="source" type="application/json">' + source + '</script><script>' + runtime + '</script>'
}

export default function WebsitePreview({ code, file }: { code: string, file: string }) {
    const [document, setDocument] = useState('')
    const [failed, setFailed] = useState(false)
    useEffect(() => {
        setFailed(false)
        const controller = new AbortController()
        if (file === 'index.html') setDocument(head + code)
        else void reactDocument(code).then(result => {
            if (!controller.signal.aborted) setDocument(result)
        }).catch(() => {
            if (!controller.signal.aborted) setFailed(true)
        })
        return () => controller.abort()
    }, [code, file])
    if (failed) return <p role='alert'>Couldn’t load the preview. Switch back to code and retry.</p>
    if (!document) return <p role='status'>Preparing preview…</p>
    return <iframe title='Website preview' className='block h-[min(65dvh,36rem)] w-full border-0 bg-white'
        sandbox='allow-scripts' referrerPolicy='no-referrer' srcDoc={document} />
}
