import {expect,test} from 'bun:test'
import {renderToStaticMarkup as render} from 'react-dom/server'
import {VerdictText,consoleLines} from '../src/app/sandbox/_browser/browser/report/ReportIdentity'
import {NetworkCards,ReportPanel} from '../src/app/sandbox/_browser/browser/report/ReportComponents'

test('saved verdict links only a matching web host',()=>{
    const text='www.vg.no is a newspaper.'
    expect(render(<VerdictText text={text} report={{target:'https://vg.no/'}}/>)).toContain('>VG</a> is a newspaper.')
    for(const target of ['javascript:alert(1)','https://vg.no.example.com/']) expect(render(<VerdictText text={text} report={{target}}/>)).toBe(text)
})
test('console fallback without duplicate output or empty sections',()=>{
    const evidenceEvents=[{type:'frame'},{type:'console',level:'info',text:'loaded'},{type:'pageerror',message:'broken'}]
    expect(consoleLines({evidenceEvents})).toEqual(['[info] loaded','[error] broken'])
    expect(consoleLines({evidenceEvents,consoleEvents:['saved']})).toEqual(['saved'])
    expect(render(<ReportPanel title='Console logs' count={0}>empty</ReportPanel>)).toBe('')
})
test('cards distinguish extracted URLs from failed requests and retain details',()=>{
    const html=render(<NetworkCards requests={[{url:'https://example.org/app.js',failure:'timeout',tlsIssuer:'issuer'}]} urls={['https://other.org']} complete/>)
    for(const value of ['timeout','issuer','Not contacted','/app.js','<details']) expect(html).toContain(value)
})
