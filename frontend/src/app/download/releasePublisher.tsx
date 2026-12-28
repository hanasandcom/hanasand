'use client'

import { useEffect, useState } from 'react'
import { getCookie } from 'hanasand/cookies'
import { backendRequestHeaders } from '@/utils/auth/backendRequestHeaders'
import { chunkSize, files, targets, versionPattern, type Release } from './releaseFiles'

async function send(action: string, body?: Blob) {
    const response = await fetch('/api/admin/cli-release?action=' + action, {
        method: 'POST', body, redirect: 'error',
        headers: backendRequestHeaders({ 'Content-Type': 'application/octet-stream' }),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(text.length < 100 ? text : 'Upload failed.')
    return text
}

async function select(folder: FileList) {
    const paths = new Map(Array.from(folder, file => [file.webkitRelativePath.split('/').slice(1).join('/'), file]))
    const manifest = paths.get('cli-releases/latest.json')
    if (!manifest || manifest.size > chunkSize) throw new Error('Select the package output folder.')
    const release: Release = JSON.parse(await manifest.text())
    if (!versionPattern.test(release.version)) throw new Error('Invalid version.')
    const assets = files.map(name => {
        const path = targets.includes(name) ? 'cli-releases/' + release.version + '/' + name : name
        const file = name === 'latest.json' ? manifest : paths.get(path)
        if (!file) throw new Error('Missing ' + name)
        return file
    })
    return { release, assets }
}

export default function ReleasePublisher() {
    const [owner, setOwner] = useState(false)
    const [bundle, setBundle] = useState<Awaited<ReturnType<typeof select>>>()
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState('')
    useEffect(() => {
        if (!getCookie('id')) return
        void Promise.resolve(window.hanasandDeviceProofReady).then(() => send('check'))
            .then(result => setOwner(result === 'OK')).catch(() => setOwner(false))
    }, [])
    if (!owner) return null

    async function publish() {
        if (!bundle) return
        setBusy(true)
        try {
            const upload = await send('start')
            const total = bundle.assets.reduce((sum, file) => sum + file.size, 0)
            let sent = 0
            for (const file of bundle.assets) {
                for (let offset = 0; offset < file.size; offset += chunkSize) {
                    const blob = file.slice(offset, offset + chunkSize)
                    await send('chunk&upload=' + upload + '&file=' + file.name + '&part=' + offset / chunkSize, blob)
                    sent += blob.size
                    setMessage(Math.floor(sent / total * 100) + '%')
                }
            }
            await send('publish&upload=' + upload)
            window.location.reload()
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Upload failed.')
            setBusy(false)
        }
    }

    return <details className='mt-4 text-sm'>
        <summary className='cursor-pointer'>Publish CLI release</summary>
        <input className='my-3 block max-w-full' type='file' disabled={busy} aria-label='Package folder'
            {...{ webkitdirectory: '' }} onChange={event => {
                setMessage('')
                setBundle(undefined)
                if (event.target.files?.length) void select(event.target.files).then(setBundle).catch(error => setMessage(error.message))
            }} />
        {bundle && <>
            <p>{bundle.release.history?.[0]?.[1]}</p>
            <button className='mt-3 rounded-lg border border-ui-border px-4 py-2' disabled={busy} onClick={publish}>
                Publish {bundle.release.version}
            </button>
        </>}
        <span className='ml-2' role='status'>{message}</span>
    </details>
}
