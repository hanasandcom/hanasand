import {expect,test} from 'bun:test'
import {navigationSteps} from '../src/app/sandbox/_browser/browser/report/navigationSteps'
import {highlightChanges,pageImage} from '../src/app/sandbox/_browser/browser/report/visualDelta'

test('older runs never turn asset redirects into page navigations',()=>{
    const report={target:'https://first/',finalUrl:'https://last/',analystReport:{
        networkEvidence:{redirectChain:['https://asset/']},
        urlTimeline:[{url:'https://first/'},{url:'https://last/'}],
    }}
    const {steps,redirects}=navigationSteps(report)
    expect(steps.map(s=>s.url)).toEqual([report.target,report.finalUrl])
    expect(redirects).toBe(0)
})
test('redirects and independent navigations remain distinct',()=>{
    const at='2026-01-02'
    const documents=[{at,url:'https://a/',status:302,durationMs:0},{at,url:'https://b/',status:200,redirectedFrom:'https://a/'},{at,url:'https://a/',status:200}]
    const result=navigationSteps({captures:[{kind:'page',networkSummary:{documents}}]})
    expect(result.redirects).toBe(1)
    expect(result.steps).toEqual(documents)
})
test('compare the most recent nonblank page and ignore tool captures',()=>{
    expect(pageImage({captures:[{image:'tool',kind:'tool'},{image:'blank',frameQuality:{looksBlank:true}},{image:'earlier',capturedAt:'2026-01-01'},{image:'latest',capturedAt:'2026-01-02'}]})).toBe('latest')
})
test('ignore small color noise and highlight the changed area',()=>{
    const before=new Uint8ClampedArray([10,20,30,255,10,20,30,255])
    const after=new Uint8ClampedArray([11,18,33,255,10,255,30,255])
    const diff=highlightChanges(before,after)
    expect(diff.percent).toBe(50)
    expect(diff.overlay[3]).toBe(0)
    expect(diff.overlay[7]).toBeGreaterThan(0)
})

test('describes dominant brightness and location without guessing the cause',()=>{
    const white=new Uint8ClampedArray(4*4*4).fill(255)
    const image=white.slice()
    for(const index of [2,3,6,7])image.fill(0,index*4,index*4+3)
    expect(highlightChanges(white,image,4).summary).toBe('25.0% of sampled pixels darkened, mostly in the top right.')
    expect(highlightChanges(image,white,4).summary).toContain('brightened')
    expect(highlightChanges(image,image,4).summary).toContain('No visible changes')
    expect(highlightChanges(image,white.fill(0),4).summary).not.toContain('mostly')
    expect(()=>highlightChanges(image,white,3)).toThrow()
})
