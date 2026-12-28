export type InferenceTiming = {
    requestedAt?: number, submittedAt?: number, startedAt?: number, queueMs?: number, firstTokenMs?: number,
    modelMs?: number, completedMs?: number, attachmentRetrievalMs?: number, attachmentExtractionMs?: number,
}

export function markInferenceStarted(timing: InferenceTiming | undefined, now: number): InferenceTiming {
    const submittedAt = timing?.submittedAt
    return { ...timing, startedAt: now, ...(submittedAt ? { queueMs: Math.max(0, now - submittedAt) } : {}) }
}

export function markInferenceProgress(timing: InferenceTiming | undefined, now: number, complete: boolean): InferenceTiming {
    const submittedAt = timing?.requestedAt ?? timing?.submittedAt
    const startedAt = timing?.startedAt
    return {
        ...timing,
        ...(timing?.firstTokenMs === undefined && submittedAt ? { firstTokenMs: Math.max(0, now - submittedAt) } : {}),
        ...(startedAt ? { modelMs: Math.max(0, now - startedAt) } : {}),
        ...(complete && submittedAt ? { completedMs: Math.max(0, now - submittedAt) } : {}),
    }
}
