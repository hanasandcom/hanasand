import { expect, spyOn, test } from 'bun:test'
import { namedSources, requestedPage } from '../src/components/ai/workbench/attachmentSelection'
import * as readers from '../src/components/ai/workbench/attachmentReaders'
import { fileContext } from '../src/components/ai/workbench/fileContext'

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

test('a complete requested page is distinguished from a truncated page or transcript', async () => {
    const pdf = spyOn(readers, 'pdfText').mockResolvedValue('Page 1 of 2\nalpha\nPage 2 of 2\nbeta')
    const audio = spyOn(readers, 'audioText').mockResolvedValue('[0s] ' + 'x'.repeat(65000))
    try {
        const context = async (name: string, query: string) => {
            const prompt = await fileContext([new File(['example'], name)], [], query)
            return JSON.parse(prompt.slice(prompt.lastIndexOf('\n') + 1))[0]
        }
        expect(await context('log.pdf', 'Quote page 2')).toMatchObject({
            scope: 'requested page', excerpt: 'Page 2 of 2\nbeta', complete: true,
        })
        expect(await context('log.pdf', 'Read all pages')).toMatchObject({
            excerpt: 'Page 1 of 2\nalpha\nPage 2 of 2\nbeta', complete: true,
        })
        pdf.mockResolvedValue('Page 1 of 2\nalpha\nPage 2 of 2\n' + 'b'.repeat(65000))
        expect(await context('log.pdf', 'Quote page 2')).toMatchObject({ scope: 'requested page', complete: false })
        pdf.mockResolvedValue('Page 1 of 2\n' + 'b'.repeat(65000) + '\nPage 2 of 2\nCobalt cabinet')
        const result = await context('log.pdf', 'Which cabinet?')
        expect(result.scope).toBe('selected passages')
        expect(result.complete).toBeUndefined()
        expect(result.excerpt).toContain('Page 2 of 2')
        expect(await context('log.mp3', '')).toMatchObject({ complete: false })
    } finally {
        pdf.mockRestore()
        audio.mockRestore()
    }
})
