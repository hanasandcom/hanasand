import { expect, test } from 'bun:test'
import { shareLineInput } from '../src/components/share/shareLineInput'

test('typing echoes immediately, edits locally and submits once on Enter', () => {
    const sent: string[] = []
    const echo: string[] = []
    const input = shareLineInput(text => echo.push(text), line => sent.push(line))
    input('l')
    expect(echo.at(-1)).toBe('l')
    input('x')
    input('\x7f')
    input('s')
    expect(sent).toEqual([])
    input('\r')
    expect(sent).toEqual(['ls\r'])
    input('pwd\n')
    input('\x03')
    input('\r')
    expect(sent).toEqual(['ls\r'])
})
