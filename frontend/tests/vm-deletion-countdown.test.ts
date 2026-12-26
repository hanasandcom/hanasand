import { expect, test } from 'bun:test'
import deletionCountdown from '../src/utils/vms/deletionCountdown'

test('scheduled VM labels update as the deadline approaches', () => {
    const label = (minutes: number) => deletionCountdown(new Date(minutes * 60000).toISOString(), 0)
    expect(label(3000)).toBe('Will be deleted in 2 days')
    expect(label(1440)).toBe('Will be deleted in 1 day')
    expect(label(120)).toBe('Will be deleted in 2 hours')
    expect(label(1)).toBe('Will be deleted in 1 minute')
    expect(label(0.5)).toBe('Will be deleted in under a minute')
    expect(label(0)).toBe('Deletion pending')
    expect(deletionCountdown(null, 0)).toBe('Scheduled for deletion')
})
