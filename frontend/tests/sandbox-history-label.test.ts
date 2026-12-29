import { expect, test } from 'bun:test'
import { historyLabel } from '../src/app/sandbox/_browser/browser/historyLabel'

test('history labels omit URL paths and retain distinct hosts', () => {
    expect(historyLabel('https://www.vg.no/article?token=abc#text')).toBe('www.vg.no')
    expect(historyLabel('vg.no/article')).toBe('vg.no')
    expect(historyLabel('https://'+ 'a'.repeat(56) +'.onion/path')).toBe('aaaaaaaaa…aaaaaaa.onion')
    expect(historyLabel('https://www.virustotal.com/gui/file/' + 'a'.repeat(64))).toBe('VirusTotal · File report')
    expect(historyLabel('https://virustotal.com.example.org/gui/file/' + 'a'.repeat(64))).toBe('virustotal.com.example.org')
})
