import { expect, test } from 'bun:test'
import { reportMetadata } from '../src/app/reportMetadata'

test('explicit report fields take priority over source descriptions', () => {
    const summary = 'Source\n' + JSON.stringify({ description: 'Industry · United States · 4.2 MB' })
    expect(reportMetadata({ summary, country: 'Not disclosed by TA' })).toEqual({ country: 'United States', claimedDataSize: '4.2 MB' })
    expect(reportMetadata({ summary, country: 'Canada', impact: { stolenVolume: '10 GB' } }))
        .toEqual({ country: 'Canada', claimedDataSize: '10 GB' })
})

test('company suffixes, sectors and incidental quantities do not supply missing fields', () => {
    const summary = JSON.stringify({ description: 'A 5 GB product · Insurance · Undisclosed' })
    expect(reportMetadata({ company: 'example.no', summary })).toEqual({
        country: 'Not disclosed by TA', claimedDataSize: 'Not disclosed by TA',
    })
})
