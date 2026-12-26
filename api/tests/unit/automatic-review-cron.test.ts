import { tiSourcePackWorkerJob } from '../../src/utils/systemCron/tiWorkflowJobProjection.ts'
import { expect, test } from 'bun:test'
import { tiAutomaticReviewJob } from '../../src/utils/systemCron.ts'
import { tiAutomaticEvaluationJob, tiCollectionJob } from '../../src/utils/systemCron/tiCollectionJobProjection.ts'

const telemetry = { scope: 'unavailable' as const, cpuPercent: null, memoryRssMb: null, memoryUsedMb: null, queueDepth: null, note: '' }

test('automatic review distinguishes paused, enabled, running and unavailable workers', () => {
    for (const [flag, counts, expected] of [
        [false, { running: 3 }, 'paused'],
        [true, {}, 'enabled'],
        [true, { running: 1 }, 'running'],
        [undefined, {}, 'blocked'],
    ] as const) {
        const job = tiAutomaticReviewJob({ ok: true, status: 200, error: null, json: { pressure: { automaticReview: { enabled: flag, counts } } } }, telemetry)
        expect(job.status).toBe(expected)
        expect(job.enabled).toBe(flag === true)
        expect(job.running).toBe(expected === 'running')
    }
    const unavailable = tiAutomaticReviewJob({ ok: false, status: 503, error: 'TI scraper returned 503', json: { pressure: { automaticReview: { enabled: false } } } }, telemetry)
    expect(unavailable.status).toBe('blocked')
    expect(unavailable.lastError).toBe('TI scraper returned 503')
})

test('disabled review retains failed-task history without reporting an active failure', () => {
    const job = tiAutomaticReviewJob({ ok: true, status: 200, error: null, json: { pressure: { automaticReview: { enabled: false, counts: { dead_letter: 22, quarantined: 5010 } } } } }, telemetry)
    expect(job.status).toBe('paused')
    expect(job.failureCount).toBe(0)
    expect(job.lastError).toBeNull()
    expect(job.logExcerpt).toContain('22 dead letter')
    const enabled = tiAutomaticReviewJob({ ok: true, status: 200, error: null, json: { pressure: { automaticReview: { enabled: true, counts: { dead_letter: 2 } } } } }, telemetry)
    expect(enabled.failureCount).toBe(2)
    expect(enabled.lastError).toContain('exhausted retries')
})

test('paused evaluation preserves history and newer successes clear resolved loop errors', () => {
    const payload = { enabled: false, counts: { dead_letter: 975 }, lastError: 'Old timeout', errorCount: 3 }
    const result = (pressure: object) => ({ ok: true, status: 200, error: null, json: { pressure: { automaticEvaluation: pressure } } })
    const paused = tiAutomaticEvaluationJob(result(payload), telemetry)
    expect(paused.failureCount).toBe(0)
    expect(paused.lastError).toBeNull()
    expect(paused.logExcerpt).toContain('975 historical failed tasks')
    expect(paused.logExcerpt).toContain('Old timeout')
    const recovered = tiAutomaticEvaluationJob(result({ ...payload, enabled: true, counts: {}, lastErrorAt: '2026-12-26T10:00:00Z', lastSuccessAt: '2026-12-26T10:01:00Z' }), telemetry)
    expect(recovered.lastError).toBeNull()
    expect(recovered.failureCount).toBe(0)
    const failed = tiAutomaticEvaluationJob(result({ ...payload, enabled: true }), telemetry)
    expect(failed.lastError).toBe('Old timeout')
    expect(failed.failureCount).toBe(978)
})

test('collection uses the latest run outcome rather than retained task-failure history', () => {
    const result = { ok: true, status: 200, error: null, json: { scheduler: { enabled: true, lastRun: { id: 'new-run', status: 'completed', failedTaskCount: 0 } }, failures: [{ runId: 'old-run', reason: 'Old timeout' }] } }
    const job = tiCollectionJob(result, telemetry)
    expect(job.failureCount).toBe(0)
    expect(job.lastError).toBeNull()
    expect(job.logExcerpt).toContain('1 retained task failures')
    result.json.scheduler.lastRun = { id: 'new-run', status: 'failed', failedTaskCount: 2, error: 'Current source timed out' } as typeof result.json.scheduler.lastRun
    const failed = tiCollectionJob(result, telemetry)
    expect(failed.failureCount).toBe(2)
    expect(failed.lastError).toBe('Current source timed out')
})

test('a request-driven source-pack worker with no work is idle, but stale or failed work remains visible', () => {
    const payload = { counts: { candidateCount: 0, packCount: 0 }, readiness: { ready: false, blockers: ['source-pack worker has not run', 'no active or collection-ready source-pack rows'] } }
    const idle = tiSourcePackWorkerJob({ ok: true, status: 200, error: null, json: payload }, telemetry)
    expect(idle.status).toBe('observable')
    expect(idle.failureCount).toBe(0)
    expect(idle.lastError).toBeNull()
    expect(idle.logExcerpt).toContain('Waiting for a source-pack request')
    payload.readiness.blockers = ['source-pack worker last run is older than 120 minutes']
    const stale = tiSourcePackWorkerJob({ ok: true, status: 200, error: null, json: payload }, telemetry)
    expect(stale.status).toBe('failed')
    expect(stale.lastError).toContain('older than 120 minutes')
})
