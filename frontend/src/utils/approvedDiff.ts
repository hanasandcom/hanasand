import { structuredPatch } from 'diff'
import type { CodeItem, ReviewEvent } from './codeReviewTypes'

type Hunk = { oldStart: number, newStart: number, lines: string[] }
export type ReviewDiff =
    | { kind: 'unavailable', reason: string }
    | { kind: 'changes', revision: string, reviewedAt: string, reviewer: string, hunks: Hunk[], added: number, removed: number }

// A manual reopening explicitly requests a full review. Never compare to a rejected version.
export function approvedDiff(
    item: CodeItem,
    approval: ReviewEvent | undefined,
    previous: (file: string, hash: string) => CodeItem | undefined,
): ReviewDiff | undefined {
    if (!approval?.approved || approval.item_id !== item.id || approval.review_hash === item.reviewHash) return
    const base = previous(item.file, approval.review_hash)
    if (!base?.changedAtCommit || base.sha256 !== approval.content_hash || base.content === undefined || item.content === undefined) {
        return { kind: 'unavailable', reason: 'The approved snapshot is unavailable. Review the full file.' }
    }
    const before = base.deleted ? '' : base.content
    const after = item.deleted ? '' : item.content
    const options = { context: 3, timeout: 100, maxEditLength: 5000 }
    const patch = structuredPatch(item.file, item.file, before, after, undefined, undefined, options)
    if (!patch) return { kind: 'unavailable', reason: 'This change is too large to compare here. Review the full file.' }
    let added = 0, removed = 0
    for (const { lines } of patch.hunks) {
        for (const line of lines) {
            if (line.startsWith('+')) added++
            if (line.startsWith('-')) removed++
        }
    }
    return {
        kind: 'changes', revision: base.changedAtCommit, reviewer: approval.reviewer, reviewedAt: approval.reviewed_at,
        hunks: patch.hunks, added, removed,
    }
}
