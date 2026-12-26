import { expect, test } from 'bun:test'
import { humanReviewLabel, requiresHumanReview } from '../src/app/dashboard/cases/caseResolution'

test('only a stored pending AI resolution requires review', () => {
    expect(requiresHumanReview({ type: 'ai' })).toBe(false)
    expect(requiresHumanReview({ type: 'automation' })).toBe(false)
    expect(requiresHumanReview({ type: 'ai', pendingStatus: 'closed' })).toBe(true)
    expect(humanReviewLabel({ type: 'ai', pendingStatus: 'resolved' })).toBe('Awaiting human review')
    expect(humanReviewLabel({ type: 'ai', confirmedAt: '2026-10-16T10:00:00Z' })).toBe('Human confirmed')
    expect(humanReviewLabel(null)).toBeUndefined()
})
