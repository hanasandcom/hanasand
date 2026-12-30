import { expect, test } from 'bun:test'
import { pageSnapshot, compareSnapshots } from '../../src/utils/automationChanges.ts'
import { parseMonitoringType } from '../../src/utils/automationInputValues.ts'

const url = 'https://example.org/'
const baseline = pageSnapshot(url, '<script src="/original.js?token=secret"></script>')
const initial = compareSnapshots(url, baseline, undefined)

test('schedules changes separately, persists no source, resets after a target edit',()=>{
    expect(parseMonitoringType('changes')).toBe('changes')
    expect(initial.warning).toBe(false)
    expect(JSON.stringify(initial)).not.toContain('secret')
    expect(compareSnapshots(url, baseline, initial.artifacts).message).toBe('No changes')
    expect(compareSnapshots(url+'edited', baseline, initial.artifacts).message).toBe('Baseline saved')
})

test('reports changed scripts, resource hosts and redirect destination',()=>{
    const snapshot = pageSnapshot(url+'new', '<script src="https://cdn.example.org/app.js"></script>')
    const difference = compareSnapshots(url,snapshot,initial.artifacts)
    expect(difference.warning).toBe(true)
    expect(difference.message).toBe('Changed · Destination, Scripts, Resource hosts, Page source')
    expect(compareSnapshots(url,snapshot,difference.artifacts).warning).toBe(false)
})
