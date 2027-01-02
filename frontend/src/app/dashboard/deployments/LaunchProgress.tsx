import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'

const stages = {
    planned: ['Plan', 'Check that the selected repository has a supported project at its root.'],
    sync_access: ['Repository access', 'Check repository permissions and renew any expired read token.'],
    clone: ['Clone', 'Check repository access and confirm the remote branch exists.'],
    sync: ['Source sync', 'Check the remote branch and confirm the VM is running and reachable.'],
    install: ['Dependencies', 'Check the lockfile and access to private packages.'],
    build: ['Build', 'Run the build locally from the same branch and check the Dockerfile and build context.'],
    run: ['Container startup', 'Check the startup command, environment variables and port conflicts in service logs.'],
    healthcheck: ['Health check', 'Check that the app listens on the configured port and responds at the health path.'],
    healthcheck_failed: ['Health check failed', 'Check the port and health path. Confirm the app listens on 0.0.0.0.'],
    manual_step_required: ['Manual step required', 'Review the repository setup and complete the required steps before retrying.'],
    blocked: ['Check deployment settings', 'Review the target VM and deployment settings before retrying.'],
} satisfies Record<AIDeploymentStage, string[]>

// Bridge messages and failure reasons may contain environment values or HTTP response bodies.
export function launchReceipt(run: Pick<AIDeployment, 'events' | 'status'>) {
    const events = Array.isArray(run.events) ? run.events : []
    const steps: {stage: AIDeploymentStage, time: string}[] = []
    for (const event of events) {
        if (typeof event?.stage !== 'string' || !Object.hasOwn(stages, event.stage) || steps.at(-1)?.stage === event.stage) continue
        const date = typeof event.timestamp === 'string' ? Date.parse(event.timestamp) : NaN
        steps.push({stage:event.stage, time:Number.isFinite(date) ? new Date(date).toISOString().slice(11,19)+' UTC' : ''})
    }
    const failed = run.status === 'failed' || run.status === 'blocked'
    const last = steps.findLast(step => step.stage !== 'blocked')
    return {steps, running:run.status === 'running', guidance:failed ? stages[last?.stage ?? 'blocked'][1] : ''}
}

function Waiting() {
    const [elapsed, update] = useState(0)
    useEffect(() => {
        const start = Date.now()
        const timer = setInterval(() => update(Math.floor((Date.now()-start)/1000)), 1000)
        return () => clearInterval(timer)
    }, [])
    return <div className='flex items-center gap-2 text-xs'>
        <LoaderCircle aria-hidden size={16} className='shrink-0 motion-safe:animate-spin'/>
        <span>{elapsed}s elapsed · Build steps appear when the server responds.</span>
    </div>
}

export default function LaunchProgress({pending, message, receipt}: {
    pending: boolean, message: string, receipt: ReturnType<typeof launchReceipt> | null
}) {
    if (!pending && !message && !receipt) return null
    return <section aria-label='Deployment progress' className='grid gap-2 rounded-lg border border-ui-border p-3'>
        <div role='status' className='flex items-start gap-2 text-ui-text'>
            {receipt?.running && <CircleCheck aria-hidden className='mt-0.5 shrink-0' size={16}/>}
            {receipt?.guidance && <CircleAlert aria-hidden className='mt-0.5 shrink-0' size={16}/>}
            <div>{message}{receipt?.guidance && <p className='mt-1'>{receipt.guidance}</p>}</div>
        </div>
        {pending && <Waiting/>}
        {!!receipt?.steps.length && <ol aria-label='Reported deployment steps' className='grid gap-1 text-xs'>
            {receipt.steps.map(({stage,time}, index) => <li key={index} className='flex flex-wrap justify-between gap-1'>
                <span>{stages[stage][0]}</span><span className='tabular-nums'>{time}</span>
            </li>)}
        </ol>}
    </section>
}
