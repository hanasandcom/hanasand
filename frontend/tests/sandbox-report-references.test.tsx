import {expect,test} from 'bun:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {ReportReferences} from '../src/app/sandbox/_browser/browser/report/ReportReferences'

test('numbers references in AI context order and links directly to the selected run',()=>{
    const base={host:'example.org',startedAt:'2026-12-02T09:23:00.000Z',resultId:'saved'}
    const html=renderToStaticMarkup(<ReportReferences reports={[{...base,id:'first'},{...base,id:'other?key=1'}]}/>)
    expect(html).toContain('[1] example.org')
    expect(html).toContain('[2] example.org')
    expect(html).toContain('/sandbox/saved?run=first')
    expect(html).toContain('/sandbox/saved?run=other%3Fkey%3D1')
    expect(renderToStaticMarkup(<ReportReferences/>)).toBe('')
})
