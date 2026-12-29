import { expect, test } from 'bun:test'
import { promptTitle } from '../src/utils/ai/conversationTitle'

test('first prompts become compact topic labels', () => {
    expect(promptTitle('Can you give me some UI design examples?')).toBe('UI design examples')
    expect(promptTitle('Help me with my 3D printer')).toBe('3D printer')
    expect(promptTitle('Explain IoMT Methodology Structure')).toBe('IoMT Methodology Structure')
    expect(promptTitle('Please start a new project and show its terminal')).toBe('New project terminal')
    expect(promptTitle('Open https://www.nasa.gov/news?x=1 and compare recent mission reports')).toBe('Nasa.gov mission report comparison')
    expect(promptTitle('open three newspapers and compare their leading headlines')).toBe('Newspaper headline comparison')
    expect(promptTitle('', 'harbor-log.txt')).toBe('Harbor-log.txt')
    expect(promptTitle('日本語の質問')).toBe('日本語の質問')
})
