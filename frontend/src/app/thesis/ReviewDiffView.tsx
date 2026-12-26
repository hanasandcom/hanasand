import type { ReviewDiff } from '@/utils/approvedDiff'

export function ReviewDiffView({ diff }: { diff: ReviewDiff }) {
    if (diff.kind === 'unavailable') return <p role='status'>{diff.reason}</p>
    return (
        <section className='review-diff' aria-label='Changes since approval'>
            <h4>Changes since approval · +{diff.added} −{diff.removed}</h4>
            <p className='code-caption'>
                Approved by {diff.reviewer} on {new Date(diff.reviewedAt).toLocaleString()} · {diff.revision.slice(0, 12)}
            </p>
            {!diff.hunks.length ? <p>No net line changes since approval.</p> : (
                <pre tabIndex={0}><code>{diff.hunks.map(({ oldStart, newStart, lines }) => (
                    <span className='review-hunk' key={oldStart + ':' + newStart}>
                        <span className='review-range'>@@ −{oldStart} +{newStart} @@</span>
                        {lines.map((line, index) => (
                            <span key={index} data-change={line[0]}>{line.replace(/\r$/, '␍')}</span>
                        ))}
                    </span>
                ))}</code></pre>
            )}
        </section>
    )
}
