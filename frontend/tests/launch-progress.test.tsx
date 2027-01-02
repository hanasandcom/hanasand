import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LaunchProgress, { launchReceipt } from '../src/app/dashboard/deployments/LaunchProgress'

function render(status: AIDeploymentStatus, stages: string[]) {
    const events = stages.map(stage => ({
        stage:stage as AIDeploymentStage, timestamp:'2026-12-30T12:34:56Z', message:'SECRET'
    }))
    return renderToStaticMarkup(createElement(LaunchProgress, {
        pending:false, message:'Deployment', receipt:launchReceipt({status, events})
    }))
}

test('only reports confirmed stages and never echoes arbitrary bridge messages or stage names', () => {
    const output = render('running', ['planned','planned','SECRET','__proto__','healthcheck'])
    expect(output).not.toContain('SECRET')
    expect(output).not.toContain('Build')
    expect(output.match(/12:34:56 UTC/g)).toHaveLength(2)
    expect(output).toContain('Health check')
})

test('guidance follows the last concrete stage before a generic block', () => {
    expect(render('blocked',['build','blocked'])).toContain('Dockerfile')
    expect(render('blocked',['healthcheck_failed','blocked'])).toContain('0.0.0.0')
    expect(render('failed',[])).toContain('Review the target VM')
    expect(render('running',['build'])).not.toContain('Dockerfile')
})

test('waiting timer makes no claims about unreported progress', () => {
    const output = renderToStaticMarkup(createElement(LaunchProgress, {pending:true,message:'Deploying',receipt:null}))
    expect(output).toContain('0s elapsed')
    expect(output).not.toContain('Reported deployment steps')
})
