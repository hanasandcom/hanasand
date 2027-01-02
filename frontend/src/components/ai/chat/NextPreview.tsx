'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { getCookie } from 'hanasand/cookies'
import { nextFiles } from './nextFiles'
import { createInstance, publish, waitForBuild } from './nextInstance'

export default function NextPreview({ source, id, openStudio }: {
    source: string, id: string, openStudio?: (id: string) => void
}) {
    const files = useMemo(() => nextFiles(source || ''), [source])
    const [machine, setMachine] = useState('')
    const [status, setStatus] = useState('')
    const [steps, setSteps] = useState<string[]>([])
    const [error, setError] = useState('')
    const [url, setUrl] = useState('')
    const [live, setLive] = useState('')
    const [slug, setSlug] = useState('')
    const [revision, refresh] = useState(0)
    const lock = useRef(false)
    const key = () => 'next-preview:' + getCookie('id') + ':' + id
    useEffect(() => {
        if (!files.length) return
        const saved = localStorage.getItem(key())
        if (saved && /^preview-[a-f0-9]{20}$/.test(saved)) setMachine(saved)
    }, [id, files])

    if (!files.length) return null
    async function run(deploy: boolean) {
        if (lock.current) return
        lock.current = true
        setError('')
        setSteps([])
        function report(message: string) {
            setStatus(message)
            setSteps(old => old.at(-1) === message ? old : [...old, message])
        }
        try {
            const user = getCookie('id')
            if (!user) throw Error('Sign in to preview your application.')
            report(deploy ? 'Publishing…' : 'Preparing your instance…')
            const vm = machine || await createInstance(files, user)
            setMachine(vm)
            localStorage.setItem(key(), vm)
            await waitForBuild(vm, user, report)
            report('Connecting the public address…')
            if (getCookie('id') !== user) throw Error('Sign in to the original account.')
            const address = await publish(vm, deploy ? slug : vm.replace('preview-', 'demo-'))
            if (deploy) setLive(address)
            else setUrl(address)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Check your instance and retry.')
        } finally {
            lock.current = false
            setStatus('')
        }
    }
    const button = 'rounded-lg bg-ui-text px-4 py-2 font-medium text-ui-canvas disabled:opacity-50'
    return <section className='my-5 grid min-w-0 grid-cols-1 gap-3 border-y border-ui-border py-4 text-sm'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <strong>Next.js</strong>
            {openStudio && <button type='button' disabled={!!status} className={button}
                onClick={() => openStudio(id)}>Open workspace ↗</button>}
            {machine && <Link className='underline' href={'/vms/' + machine}>Manage instance ↗</Link>}
        </div>
        <details className='text-ui-muted'>
            <summary className='cursor-pointer'>{files.length} project files</summary>
            {files.map(file => <div key={file.path} className='break-all font-mono text-xs'>{file.path}</div>)}
        </details>
        {!url ? <>
            <p className='text-ui-muted'>Uses one of three free personal instances. Anyone with the link can open it.
                Review the code and remove secrets first. Idle instances sleep.</p>
            <button type='button' disabled={!!status} className={button + ' w-fit'} onClick={() => run(false)}>
                {machine ? 'Reconnect preview' : 'Start server preview'}
            </button>
        </> : <>
            <div className='flex flex-wrap justify-between gap-2'>
                <a href={url} target='_blank' rel='noopener noreferrer' className='underline'>Open preview ↗</a>
                <button type='button' onClick={() => refresh(n => n + 1)}>Reload preview</button>
            </div>
            <iframe key={revision} title='Next.js server preview' src={url} referrerPolicy='no-referrer'
                sandbox='allow-scripts allow-same-origin allow-forms' className='h-96 w-full rounded-xl border border-ui-border bg-white'/>
            {live ? <a href={live} target='_blank' rel='noopener noreferrer' className='break-all underline'>Published at {live} ↗</a>
                : <form className='flex flex-wrap items-center gap-2' onSubmit={event => { event.preventDefault(); run(true) }}>
                    <label className='flex min-w-0 flex-1 items-center rounded-lg border border-ui-border px-3 py-2'>
                        <input aria-label='Public app name' placeholder='app-name' value={slug} required disabled={!!status}
                            className='min-w-0 flex-1 bg-transparent' onChange={e => setSlug(e.target.value.toLowerCase())}/>
                        <span className='text-ui-muted'>.hanasand.com</span>
                    </label>
                    <button className={button} disabled={!!status}>Deploy</button>
                </form>}
            <p className='text-xs text-ui-muted'>Publishing adds a public address to this same instance. Both links share its data.</p>
        </>}
        {status && <p role='status'>{status}</p>}
        {steps.length > 1 && <details className='text-xs text-ui-muted'>
            <summary className='cursor-pointer'>Build progress</summary>
            <ol className='mt-2 grid gap-1'>
                {steps.map((step, i) => <li key={i}>{i + 1}. {step}</li>)}
            </ol>
        </details>}
        {error && <div role='alert' className='grid gap-2 justify-items-start'>
            <p>{error}</p>
            <Link className='underline' href='/vms' target='_blank' rel='noopener noreferrer'>Manage personal instances ↗</Link>
            {machine && !url && <button type='button' className='underline' onClick={() => {
                localStorage.removeItem(key())
                setMachine('')
                setError('')
            }}>Disconnect preview without deleting instance</button>}
        </div>}
    </section>
}
