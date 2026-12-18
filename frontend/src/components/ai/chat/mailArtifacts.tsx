'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Mail, Paperclip } from 'lucide-react'
import { mailUiApi } from '@/components/mail/mailUiApi'

type MailSearchResult = {
    messageId: string
    mailboxUser: string
    mailboxId: string
    subject: string
    from: Array<{ name?: string, email?: string }>
    receivedAt?: string
    preview?: string
    hasAttachment?: boolean
}

function mailHref({ mailboxUser, mailboxId, messageId }: Pick<MailSearchResult, 'mailboxUser' | 'mailboxId' | 'messageId'>) {
    return '/dashboard/mail?' + new URLSearchParams({ mailboxUser, mailboxId, messageId })
}

export function MailArtifacts({ artifacts }: { artifacts: AIArtifact[] }) {
    const mailArtifacts = artifacts.filter((artifact) => artifact.kind === 'mail_search_results' || artifact.kind === 'mail_message')
    if (!mailArtifacts.length) return null

    return <div className='mt-3 space-y-3'>
        {mailArtifacts.map((artifact, index) => artifact.kind === 'mail_search_results'
            ? <MailSearchResults key={`${artifact.kind}-${index}`} artifact={artifact} />
            : <MailMessageArtifact key={`${artifact.kind}-${index}`} artifact={artifact} />)}
    </div>
}

function MailSearchResults({ artifact }: { artifact: AIArtifact }) {
    const data = artifact.data
    const results = Array.isArray(data?.results) ? data.results.flatMap((value) => {
        if (!value || typeof value !== 'object') return []
        const row = value as Record<string, unknown>
        if (typeof row.messageId !== 'string' || typeof row.mailboxUser !== 'string'
            || typeof row.mailboxId !== 'string' || typeof row.subject !== 'string') return []
        const from = Array.isArray(row.from) ? row.from.flatMap((address) => {
            if (!address || typeof address !== 'object') return []
            const item = address as Record<string, unknown>
            return [{
                ...(typeof item.name === 'string' ? { name: item.name } : {}),
                ...(typeof item.email === 'string' ? { email: item.email } : {}),
            }]
        }) : []
        return [{
            messageId: row.messageId, mailboxUser: row.mailboxUser, mailboxId: row.mailboxId,
            subject: row.subject, from,
            ...(typeof row.receivedAt === 'string' ? { receivedAt: row.receivedAt } : {}),
            ...(typeof row.preview === 'string' ? { preview: row.preview } : {}),
            ...(typeof row.hasAttachment === 'boolean' ? { hasAttachment: row.hasAttachment } : {}),
        } satisfies MailSearchResult]
    }) : []
    return <section aria-label='Mail search results' className='rounded-xl border border-ui-border bg-ui-raised p-3'>
        <div className='mb-2 flex items-center gap-2 text-sm font-semibold text-ui-text'>
            <Mail className='h-4 w-4' />{artifact.title || 'Mail search results'}
        </div>
        {results.length ? <div className='space-y-2'>
            {results.map((result) => <Link
                key={mailHref(result)}
                href={mailHref(result)}
                prefetch={false}
                className='block w-full rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5 text-left hover:border-ui-primary/50'
            >
                <div className='flex items-start justify-between gap-3'>
                    <div className='min-w-0'>
                        <div className='truncate text-sm font-medium text-ui-text'>{result.subject || '(No subject)'}</div>
                        <div className='mt-0.5 truncate text-xs text-ui-muted'>
                            {result.from.map((address) => address.name || address.email).filter(Boolean).join(', ') || 'Unknown sender'}
                            {result.receivedAt ? ` · ${formatMailDate(result.receivedAt)}` : ''}
                        </div>
                    </div>
                    {result.hasAttachment ? <Paperclip
                        aria-label='Has attachment' className='mt-0.5 h-3.5 w-3.5 shrink-0 text-ui-muted'
                    /> : null}
                </div>
                {result.preview ? <p className='mt-1 line-clamp-2 text-xs text-ui-muted'>{result.preview}</p> : null}
            </Link>)}
        </div> : <p className='text-sm text-ui-muted'>No matching messages.</p>}
    </section>
}

function MailMessageArtifact({ artifact }: { artifact: AIArtifact }) {
    const data = artifact.data
    if (!data || typeof data.messageId !== 'string' || typeof data.mailboxUser !== 'string'
        || typeof data.mailboxId !== 'string') return null
    const subject = typeof data.subject === 'string' ? data.subject : artifact.title || 'Email'
    const text = typeof data.text === 'string' ? data.text : ''
    const from = formatAddresses(data.from)
    const to = formatAddresses(data.to)
    const attachments = Array.isArray(data.attachments) ? data.attachments.filter((item): item is {
        blobId: string, name: string, type?: string, size?: number
    } => (
        Boolean(item) && typeof item === 'object'
        && typeof (item as Record<string, unknown>).blobId === 'string'
        && typeof (item as Record<string, unknown>).name === 'string'
    )).slice(0, 30) : []
    return <section className='rounded-xl border border-ui-border bg-ui-raised p-3'>
        <div className='flex items-start justify-between gap-3'>
            <div className='min-w-0'>
                <h3 className='truncate text-sm font-semibold text-ui-text'>{subject}</h3>
                {from ? <p className='mt-1 text-xs text-ui-muted'>From {from}</p> : null}
                {to ? <p className='mt-0.5 text-xs text-ui-muted'>To {to}</p> : null}
            </div>
            <Link
                href={mailHref({ mailboxUser: data.mailboxUser, mailboxId: data.mailboxId, messageId: data.messageId })}
                prefetch={false}
                className='shrink-0 rounded-lg border border-ui-border px-2.5 py-1.5 text-xs font-medium text-ui-text hover:bg-ui-panel'
            >Open email</Link>
        </div>
        {text ? <p className='mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-ui-panel p-3 text-sm text-ui-text'>
            {text}
        </p> : null}
        {attachments.length ? <ul aria-label='Email attachments' className='mt-3 flex flex-wrap gap-2'>
            {attachments.map((attachment, index) => <MailAttachment
                key={`${attachment.blobId}-${index}`}
                mailboxUser={data.mailboxUser as string}
                attachment={attachment}
            />)}
        </ul> : null}
    </section>
}

function MailAttachment({ mailboxUser, attachment }: {
    mailboxUser: string
    attachment: { blobId: string, name: string, type?: string, size?: number }
}) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    async function download() {
        setBusy(true)
        setError('')
        try {
            const response = await mailUiApi.fetchMailBlob(mailboxUser, attachment.blobId, attachment.name)
            if (!response.ok) throw new Error('Could not download this attachment.')
            const url = URL.createObjectURL(await response.blob())
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = attachment.name
            anchor.click()
            window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Could not download this attachment.')
        } finally {
            setBusy(false)
        }
    }
    return <li className='flex items-center gap-2 rounded-md border border-ui-border bg-ui-panel px-2 py-1 text-xs text-ui-muted'>
        <button
            type='button'
            onClick={() => void download()}
            disabled={busy}
            className='font-medium text-ui-text hover:underline disabled:opacity-60'
        >
            {busy ? 'Downloading…' : attachment.name}
        </button>
        {typeof attachment.size === 'number' ? <span>{formatSize(attachment.size)}</span> : null}
        {error ? <span role='alert' className='text-ui-warning'>{error}</span> : null}
    </li>
}

function formatAddresses(value: unknown) {
    if (!Array.isArray(value)) return ''
    return value.flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const address = item as Record<string, unknown>
        if (typeof address.name === 'string') return [address.name]
        if (typeof address.email === 'string') return [address.email]
        return []
    }).join(', ')
}

function formatMailDate(value: string) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function formatSize(value: number) {
    return value < 1024 * 1024 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`
}
