import { expect, test } from 'bun:test'
import { monitoringCause } from '../../src/utils/monitoringCause.ts'
import { monitoringIssueFingerprint } from '../../src/utils/monitoringIssues.ts'

test('one incident per site and warning type despite fluctuating scores', () => {
    const key = (message: string, target = 'https://example.org/') =>
        monitoringIssueFingerprint({ target_url: target, monitoring_type: 'browser' }, 'warning', message)
    const first = 'example.org · Visual change · 6.0% of tiles · VirusTotal 1/93 · urlquery 0'
    const later = 'example.org · No visual change · VirusTotal 2/92 · urlquery unavailable'
    const visual = first.replace('1/93', '0/93')
    const missing = later.replace('2/92', '0/92')
    expect(key(first)).toBe(key(later))
    expect(monitoringCause(first)).toBe(monitoringCause(later))
    expect(key(first)).not.toBe(key(first, 'https://example.net/'))
    expect(new Set([key(first), key(visual), key(missing)]).size).toBe(3)
    expect(key(first)).toBe(key(visual.replace('urlquery 0', 'urlquery 1')))
})
