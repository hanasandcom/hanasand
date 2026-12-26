import { useCallback, useEffect, useState } from 'react'
import { reviewStatus, type CodeItem, type ReviewEvent } from '@/utils/codeReviewTypes'
import { ItemIcon, StatusIcon, statusNames } from './codeReviewShared'
import { ReviewHistory } from './ReviewHistory'
import { ReviewDiffView } from './ReviewDiffView'
import type { ReviewDiff } from '@/utils/approvedDiff'

type Props = {
    canReview: boolean
    item: CodeItem
    onReview: (event: ReviewEvent) => void
}

export function SourceDetail({ item, onReview, canReview }: Props) {
    const [detail, setDetail] = useState<{ item: CodeItem, history: ReviewEvent[], diff?: ReviewDiff } | null>(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [reviewOpen, setReviewOpen] = useState(false)
    const [more, setMore] = useState(false)

    const load = useCallback(async (signal?: AbortSignal) => {
        setError('')
        try {
            const params = new URLSearchParams({ id: item.id })
            const response = await fetch(`/api/thesis/code?${params}`, {
                cache: 'no-store',
                signal,
            })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error)
            if (signal?.aborted) return
            if (result.item.reviewHash !== item.reviewHash) throw new Error('File changed. Refresh the list before reviewing.')
            setDetail(result)
            setMore(result.history.length === 50)
        } catch (cause) {
            if (!signal?.aborted) {
                setError(cause instanceof Error ? cause.message : 'Source could not be loaded.')
            }
        }
    }, [item.id, item.reviewHash, item.review?.event_id])

    useEffect(() => {
        const controller = new AbortController()
        void load(controller.signal)
        return () => controller.abort()
    }, [load])

    async function approve(approved: boolean) {
        if (!detail || busy) return
        setBusy(true)
        setError('')
        try {
            const response = await fetch('/api/thesis/code', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: item.id,
                    sha256: detail.item.sha256,
                    reviewHash: detail.item.reviewHash,
                    approved,
                    eventId: crypto.randomUUID(),
                }),
            })
            const event = await response.json()
            if (!response.ok) throw new Error(event.error)
            onReview(event)
            await load()
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Review could not be saved.')
        } finally {
            setBusy(false)
        }
    }

    async function loadOlderReviews() {
        if (!detail) return
        setBusy(true)
        try {
            const before = detail.history.at(-1)!.event_id
            const params = new URLSearchParams({ id: item.id, before })
            const response = await fetch(`/api/thesis/code?${params}`)
            const result = await response.json()
            if (!response.ok) throw new Error(result.error)
            setDetail(current => current && ({
                ...current,
                history: [...current.history, ...result.history],
            }))
            setMore(result.history.length === 50)
        } catch {
            setError('Older reviews could not be loaded.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <article className='code-detail' aria-label='Selected code item'>
            <div className='code-detail-heading'>
                <ItemIcon item={item} />
                <h3>{item.title}</h3>
                <button
                    aria-label={`Review status: ${statusNames[reviewStatus(item)]}`}
                    aria-expanded={reviewOpen}
                    onClick={() => setReviewOpen(!reviewOpen)}
                >
                    <StatusIcon item={item} />
                </button>
            </div>
            <p className='code-caption'>
                {item.file}{item.line ? `:${item.line}` : ''} · {statusNames[reviewStatus(item)]}
            </p>
            <p className='code-caption'>Git snapshot: {item.changedAtCommit?.slice(0, 12)}</p>
            {item.deleted && <p role='status'>Deleted from Git. Review the removal using its previous content below.</p>}
            {error && (
                <div role='alert'>
                    {error} <button onClick={() => load()}>Retry</button>
                </div>
            )}
            {!detail && !error && <p role='status'>Loading source…</p>}
            {reviewOpen && (
                <ReviewHistory
                    item={item}
                    detail={detail}
                    canReview={canReview}
                    busy={busy}
                    more={more}
                    onApprove={approve}
                    onLoadMore={loadOlderReviews}
                />
            )}
            <details>
                <summary>SHA-256 and version details</summary>
                <code>Source: {item.sha256}<br />Review version: {item.reviewHash}</code>
            </details>
            {detail?.diff && <ReviewDiffView diff={detail.diff} />}
            {detail?.diff?.kind === 'changes' && canReview && !reviewOpen && reviewStatus(item) === 'changed' && (
                <div>
                    <button disabled={busy} onClick={() => approve(true)}>Approve this version</button>
                </div>
            )}
            <details key={detail?.diff?.kind || 'full'} open={detail?.diff?.kind !== 'changes'}>
                <summary>{item.deleted ? 'Content before deletion' : 'Full content'}</summary>
                {detail && <pre tabIndex={0}><code>{detail.item.content}</code></pre>}
            </details>
        </article>
    )
}
