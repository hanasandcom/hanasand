'use client'

import WebsitePreview, { pageFile } from './WebsitePreview'
import { parseCard, AnswerCard } from './answerCard'
import { useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import hljs from 'highlight.js'
import '@styles/github.css'
import { Check, Clipboard, Download } from 'lucide-react'
import { parseAttachmentReference, type AttachmentReference } from './attachmentCitation'

const markdownClassName = [
    'max-w-none has-[pre]:basis-full! has-[iframe]:basis-full! wrap-break-word text-[15px] leading-7 text-ui-text',
    '[&_p]:my-3 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
    '[&_h1]:mb-4 [&_h1]:mt-7 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:tracking-tight',
    '[&_h2]:mb-3 [&_h2]:mt-7 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight',
    '[&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-semibold',
    '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6',
    '[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-6 [&_li]:pl-1',
    '[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-ui-primary/50',
    '[&_blockquote]:pl-4 [&_blockquote]:text-ui-muted',
    '[&_a]:text-ui-primary [&_a]:underline [&_a]:underline-offset-4',
    '[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse',
    '[&_th]:border [&_th]:border-ui-border [&_th]:bg-ui-raised [&_th]:px-3 [&_th]:py-2',
    '[&_th]:text-left [&_td]:border [&_td]:border-ui-border [&_td]:px-3 [&_td]:py-2',
    '[&_hr]:my-6 [&_hr]:border-ui-border',
].join(' ')

const codeBlockClassName = [
    'my-4 overflow-hidden rounded-xl border border-ui-border bg-ui-canvas',
    '[&_code]:block [&_code]:min-w-0 [&_code]:overflow-x-auto',
    '[&_code]:rounded-none [&_code]:bg-transparent [&_code]:px-4 [&_code]:py-3',
    '[&_code]:font-mono [&_code]:text-[13px] [&_code]:leading-6 [&_code]:text-ui-text',
].join(' ')

// Only normalize assistant prose. Leave code, quotations and link destinations intact.
function sentenceBreaks() {
    type Node = { type: string; value?: string; children?: Node[] }
    function visit(node: Node) {
        if (['blockquote', 'link', 'linkReference'].includes(node.type)) return
        if (node.type === 'text' && node.value) {
            node.value = node.value.replace(/"[^"\n]*"|“[^”\n]*”|[ \t]*—[ \t]*([a-z]?)/g,
                (match, next) => next === undefined ? match : '. ' + next.toUpperCase())
        }
        node.children?.forEach(visit)
    }
    return visit
}

export function MarkdownBlock({ content, assistant, pages, sources, onAttachmentReference }: {
    sources?: {url: string, read: boolean}[], content: string, assistant?: boolean, pages?: { host: string, favicon?: string }[],
    onAttachmentReference?: (reference: AttachmentReference) => void,
}) {
    const card=assistant && parseCard(content)
    if(card) {
        const site=card.rows.find(([key])=>key==='Website')?.[1]
        const icon=pages?.find(page=>site==='https://'+page.host)?.favicon
        const read=site && sources?.some(row=>row?.read === true && typeof row.url === 'string' && URL.canParse(row.url) && new URL(row.url).origin===site)
        return <AnswerCard card={card} favicon={icon || (read ? site+'/favicon.ico' : undefined)}/>
    }
    // A number followed by a period is otherwise parsed as an empty ordered list.
    if (/^\s*\d+\.\s*$/.test(content)) return <div className={markdownClassName}>{content}</div>
    return <div className={markdownClassName}>
        <ReactMarkdown
            remarkPlugins={assistant ? [remarkGfm, sentenceBreaks] : [remarkGfm]}
            skipHtml
            urlTransform={url => url.startsWith('hanasand-attachment:/') ? url : defaultUrlTransform(url)}
            components={{
                a({ href, title, children }) {
                    const reference = href ? parseAttachmentReference(href) : null
                    if (assistant && reference && onAttachmentReference) return <button type='button'
                        onClick={() => onAttachmentReference(reference)}
                        className='inline rounded-full bg-ui-primary/10 px-2 text-xs text-ui-primary hover:bg-ui-primary/20'>
                        {children}
                    </button>
                    if (!assistant || !title || !href?.startsWith('https://') || !/^\d+$/.test(String(children)) || !URL.canParse(href)) {
                        return <a href={href} title={title}>{children}</a>
                    }
                    const host = new URL(href).hostname
                    const icon = pages?.find(page => page.host === host)?.favicon
                    const [headline, passage] = title.split(' | ')
                    return <a href={href} aria-label={host + ' · ' + headline}
                        className='group relative inline-flex rounded-full bg-ui-text/10 px-2 text-xs tabular-nums'>
                        {children}
                        <span role='tooltip' className='absolute bottom-full left-1/2 z-20 mb-1 hidden w-64 -translate-x-1/2 rounded-xl border border-ui-border bg-ui-raised p-3 text-left leading-5 text-ui-text shadow-xl group-hover:block group-focus:block'>
                            <span className='flex items-center gap-2 text-ui-muted'>
                                {icon && <img alt='' src={icon} width={14} height={14} />}{host}
                            </span>
                            <strong className='block'>{headline}</strong>
                            {passage}
                        </span>
                    </a>
                },
                code({ className, children, ...props }) {
                    const language = /language-([\w-]+)/.exec(className || '')?.[1]
                    return language
                        ? <code className={`font-mono ${className || ''}`} {...props}>{String(children).replace(/\n$/, '')}</code>
                        : <code className='rounded bg-ui-raised px-1.5 py-0.5 font-mono text-[0.9em] text-ui-text' {...props}>{children}</code>
                },
                pre: /app\/api\/|fetch\(['"` ]*\/api\//.test(content) ? ServerCode : CodeBlock,
            }}
        >
            {content}
        </ReactMarkdown>
    </div>
}

function ServerCode({ children }: { children?: ReactNode }) {
    return <CodeBlock server>{children}</CodeBlock>
}

function CodeBlock({ children, server }: { children?: ReactNode, server?: boolean }) {
    const [preview, setPreview] = useState('')
    const [copied, setCopied] = useState(false)
    const codeElement = children as ReactElement<{ children?: ReactNode, className?: string }>
    const code = String(codeElement.props.children ?? '')
    const language = /language-([\w-]+)/.exec(codeElement.props.className || '')?.[1]
    const file = server ? null : pageFile(code, language)
    const viewing = Boolean(file && preview && preview === code)
    const highlightedCode = viewing ? '' : highlightMarkdownCode(code, language)

    function downloadPage() {
        if (!file) return
        const type = file === 'index.html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
        const url = URL.createObjectURL(new Blob([code], { type }))
        const link = document.createElement('a')
        link.href = url
        link.download = file
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    }

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(code)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
        } catch {
            setCopied(false)
        }
    }

    return <div className={codeBlockClassName}>
        <div className='flex h-9 items-center justify-between border-b border-ui-border px-3 text-xs text-ui-muted'>
            <span className='mr-auto'>{language || 'Code'}</span>
            {file && <>
                <button type='button' onClick={() => setPreview(viewing ? '' : code)}
                    className='rounded-md bg-ui-raised px-2 py-1 text-ui-text hover:bg-ui-panel'>
                    {viewing ? 'Code' : 'Preview'}
                </button>
                <button type='button' onClick={downloadPage} aria-label={'Download ' + (file === 'index.html' ? 'HTML' : file)}
                    title={'Download ' + file} className='mx-1 rounded p-2 hover:bg-ui-raised hover:text-ui-text'>
                    <Download className='size-3.5'/>
                </button>
            </>}
            <button type='button' onClick={() => void copyCode()} aria-label='Copy code' className='inline-flex items-center gap-1.5 rounded px-2 py-1 hover:bg-ui-raised hover:text-ui-text'>
                {copied ? <Check className='h-3.5 w-3.5' /> : <Clipboard className='h-3.5 w-3.5' />}
                {copied ? 'Copied' : 'Copy'}
            </button>
        </div>
        {viewing && file ? <WebsitePreview code={code} file={file}/> :
            <pre className={file ? 'm-0 max-h-[50dvh] overflow-auto' : 'm-0 overflow-x-auto'}>
                <code
                    className='hljs block min-w-0 font-mono text-[13px] leading-6'
                    dangerouslySetInnerHTML={{ __html: highlightedCode }}
                />
            </pre>}
    </div>
}

export function highlightMarkdownCode(code: string, language?: string) {
    if (language && hljs.getLanguage(language)) return hljs.highlight(code, { language }).value
    return hljs.highlightAuto(code).value
}
