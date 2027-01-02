import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

function bundle() {
    const entry = `import {createRoot} from 'react-dom/client'
import MapView from './src/app/dashboard/applications/InfrastructureMap'
const services=['web','database','redis'].map(role=>({role,running:1,total:1,cpu:12,memory:40,restarts:0}))
const data={services,edges:[['web','database']],domains:[{site:'hello.example.org',port:3000}]}
const app={serviceName:'Example',vmName:'demo',guestPort:3000,status:'running'}
createRoot(document.querySelector('#root')).render(<MapView data={data} app={app}/>)`
    return execFileSync('bun', ['-'], { cwd: process.cwd(), maxBuffer: 10000000, encoding: 'utf8', input: `
const result=await Bun.build({entrypoints:['virtual:app'],target:'browser',define:{'process.env.NODE_ENV':'"production"'},
plugins:[{name:'entry',setup(builder){
    builder.onResolve({filter:/^virtual:app$/},()=>({path:'entry',namespace:'fixture'}))
    builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:process.cwd(),contents:${JSON.stringify(entry)}}))
}}]})
if(!result.success) throw Error(result.logs.join('\\n'))
console.log(await result.outputs[0].text())` })
}

for (const width of [390,1366]) test('inspect configured service connections at '+width,async ({page})=>{
    await page.setViewportSize({width,height:820})
    await page.addInitScript('window.process={env:{NODE_ENV:"production"}}')
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<div id="root"></div>'}))
    await page.goto('http://127.0.0.1:38192/applications')
    await page.addScriptTag({content:bundle()})
    await expect(page.getByText('hello.example.org')).toBeVisible()
    await page.getByRole('button',{name:'Web'}).click()
    await expect(page.getByText(/Uses Bundled PostgreSQL/)).toBeVisible()
    await expect(page.getByText('hello.example.org')).toHaveCount(0)
    await page.getByRole('button',{name:'Bundled PostgreSQL'}).last().click()
    await expect(page.getByText(/Used by Web/)).toBeVisible()
    await page.getByRole('button',{name:'Redis'}).click()
    await expect(page.getByText(/Used by Web/)).toHaveCount(0)
    await expect(page.getByText(/CPU 12%/)).toBeVisible()
})
