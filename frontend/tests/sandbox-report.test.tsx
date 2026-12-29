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

import {ReportEvidence,findings} from '../src/app/sandbox/_browser/browser/report/ReportEvidence'
test('saved assessments avoid repeating a clean conclusion',()=>{
    const html=render(<VerdictText report={{target:'https://vg.no/'}} text='www.vg.no is a newspaper. No security alerts were triggered during capture. The page loaded normally with connections to Schibsted infrastructure and Google Fonts. No concrete threats were identified in this capture.'/>)
    expect(html).toEndWith('is a newspaper. No threats were found during this run.</span>')
})
test('captured HTML stays inert and device checks are distinct from download warnings',()=>{
    const report={captures:[{evidence:{sourceCode:'<script>navigator.platform</script>'}}]}
    expect(findings(report,[])).toHaveLength(1)
    expect(findings(report,[])[0]).toContain('Device check')
    const html=render(<ReportEvidence report={report} logs={['[error] broken']} requests={[{durationMs:30,url:'https://example.org'}]}/>)
    for(const word of ['&lt;script&gt;','30 ms','broken','Load times','Source code','Logs']) expect(html).toContain(word)
    expect(html).not.toContain('<script>')
    expect(findings({captures:[{evidence:{textExcerpt:'PowerShell Invoke-WebRequest Invoke-Expression'}}]},[])[0]).toContain('Possible dropper')
})

import {formatSource} from '../src/app/sandbox/_browser/browser/report/CapturedSource'
test('source separates elements and preserves quoted attribute values',()=>{
    const pretty=formatSource('<html><body><img alt="a > b"><p>hello</p></body></html>')
    expect(pretty).toContain('    <img alt="a > b">\n    <p>\n      hello')
})

import {extraNarrative} from '../src/app/sandbox/_browser/browser/report/ReportIdentity'
test('summary drops redundant verdict boilerplate but keeps unique evidence',()=>{
    expect(extraNarrative('Loaded https://example.org/ and captured 2 screenshots. No signs of suspicious activity was observed. A redirect was recorded.', 'No signs of suspicious activity.')).toBe('A redirect was recorded.')
})
