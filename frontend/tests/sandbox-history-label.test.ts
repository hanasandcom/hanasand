import { expect, test } from 'bun:test'
import { historyParts } from '../src/app/sandbox/_browser/browser/historyLabel'

test('keeps the registrable domain independent from scrolling text', () => {
    expect(historyParts('https://shop.example.co.uk/article?token=abc#text')).toEqual({domain:'example.co.uk',prefix:'shop.',path:'/article'})
    expect(historyParts('https://www.vg.no/').domain).toBe('vg.no')
    expect(historyParts('a.user.github.io').domain).toBe('user.github.io')
    expect(historyParts('https://8.8.8.8:8000/test').domain).toBe('8.8.8.8')
    expect(historyParts('https://'+ 'a'.repeat(56) +'.onion/path').domain).toEndWith('.onion')
    expect(historyParts('https://www.virustotal.com/gui/file/' + 'a'.repeat(64))).toEqual({domain:'virustotal.com',prefix:'www.',path:'/gui/file/' + 'a'.repeat(64)})
    expect(historyParts('https://virustotal.com.example.org/gui/file/' + 'a'.repeat(64)).domain).toBe('example.org')
})
