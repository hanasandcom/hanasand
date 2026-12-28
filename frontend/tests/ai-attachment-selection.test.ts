import { expect, test } from 'bun:test'
import { namedSources, requestedPage } from '../src/components/ai/workbench/attachmentSelection'

test('select exact filenames and retain sources for broader questions', () => {
    const files = ['one.pdf','two.zip','extra-one.pdf','recording.mp3'].map(name => ({name}))
    expect(namedSources(files, 'Quote page 2 of one.pdf and the text in TWO.zip.')).toEqual(files.slice(0,2))
    expect(namedSources(files, 'Quote extra-one.pdf')).toEqual([files[2]])
    expect(namedSources(files, 'Compare one.pdf to the recording')).toEqual(files)
    expect(namedSources(files, 'Check all files except one.pdf')).toEqual(files)
})

test('select a single explicit page and preserve ranges', () => {
    const text = 'Page 1 of 3\na\nPage 2 of 3\nb\nPage 3 of 3\nc'
    expect(requestedPage(text,'Read only the first page')).toBe('Page 1 of 3\na\n')
    expect(requestedPage(text,'Quote page 2')).toBe('Page 2 of 3\nb\n')
    expect(requestedPage(text,'Quote the last page')).toBe('Page 3 of 3\nc')
    expect(requestedPage(text,'Quote page 2 and 3')).toBeUndefined()
    expect(requestedPage(text,'Quote page 2-3')).toBeUndefined()
})

test('generic named source kinds and aliases retain all possibly relevant attachments', () => {
    const files = ['field-report.pdf','observations.zip','recording-example.mp3'].map(name => ({name}))
    for (const prompt of [
        'Quote both files and sources',
        'Quote the second attachment',
        'Read the file and archive',
        'Transcribe the audio file',
        'Tell me what the PDF and ZIP contain',
        'Compare field-report.pdf and observations.zip',
    ]) expect(namedSources(files,prompt)).toEqual(files)
})

test('filename boundary does not conflate extension prefixes', () => {
    const files=[{name:'x.pdf'},{name:'x.pdf.zip'}]
    expect(namedSources(files,'Read x.pdf first')).toEqual([files[0]])
    expect(namedSources(files,'Read x.pdf.zip')).toEqual([files[1]])
})
