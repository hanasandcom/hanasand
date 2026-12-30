import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

test('dashboard review keeps long fields in bounds and sends only retained context', async ({page}) => {
    const code = execFileSync('bun', ['-'], { encoding: 'utf8', maxBuffer: 5000000, input: `
const result = await Bun.build({entrypoints:['virtual:app'],target:'browser',define:{'process.env.NODE_ENV':'"production"'},
    plugins:[{name:'entry',setup(builder){
        builder.onResolve({filter:/^virtual:app$/},()=>({path:'entry',namespace:'fixture'}))
        builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:process.cwd(),contents:\`
import {createRoot} from 'react-dom/client'
import {DashboardPage, DashboardPanel} from 'hanasand/dashboard'
import {AskAboutResource} from './src/components/dashboard/AskAboutResource'
import {homeChat} from './src/components/header/homeChat'
homeChat.addEventListener('open', e => document.querySelector('output').textContent = e.detail)
createRoot(document.querySelector('main')).render(<>
    <div className="dashboard-surface"><DashboardPage><DashboardPanel>
        <AskAboutResource question="Check service" facts={{service:'x'.repeat(160), failures:0}}/>
    </DashboardPanel></DashboardPage></div>
    <DashboardPanel id="outside"/>
</>)\`}))
    }}]})
if (!result.success) throw Error(result.logs.join('\\n'))
console.log(await result.outputs[0].text())` })
    await page.setContent('<!doctype html><main></main><output></output>')
    const from = resolve('src/app/globals.css')
    const styles = await postcss([tailwind()]).process(readFileSync(from, 'utf8'), {from})
    await page.addStyleTag({content: styles.css})
    const dashboard = resolve('src/app/dashboard/dashboard.css')
    const local = await postcss([tailwind()]).process(readFileSync(dashboard, 'utf8'), {from: dashboard})
    await page.addStyleTag({content: local.css})
    await page.addScriptTag({content: code, type:'module'})
    const ask = page.getByRole('button', {name:'Ask AI'})
    const dialog = page.getByRole('dialog')
    await expect(page.locator('.dashboard-surface section')).toHaveCSS('border-top-width', '0px')
    await expect(page.locator('#outside')).toHaveCSS('border-top-width', '1px')
    await page.setViewportSize({width:320, height:480})
    await ask.click()
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('output')).toBeEmpty()
    await ask.click()
    await page.getByLabel('Remove service').click()
    await page.getByLabel('Question', {exact:true}).fill('Check errors')
    await page.getByText('Send to AI').click()
    await expect(page.locator('output')).toContainText('Check errors')
    await expect(page.locator('output')).toContainText('"failures":0')
    await expect(page.locator('output')).not.toContainText('service')
})
