import { useCallback, useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'

type Settings = {
    identity: string, archiveReady: boolean, stopped: boolean, size: { memory: number, disk: number } | null,
    policy?: { archive: boolean, enabled: boolean, retention: number, last_success?: string, note: string },
}
const field = 'rounded border border-ui-border bg-ui-panel p-2'
const button = 'min-h-10 font-semibold text-ui-primary disabled:opacity-50'

export default function VmBackupSettings({ vm }: { vm: VM }) {
    const [settings, setSettings] = useState<Settings>()
    const [message, setMessage] = useState('')
    const [busy, setBusy] = useState(false)
    const [version, setVersion] = useState(0)
    const org = vm.organization_id
    const name = vm.name
    const load = useCallback(async (body?: string) => {
        setBusy(true)
        setMessage('')
        try {
            const headers = new Headers()
            if (org) headers.set('x-organization-id', org)
            const response = await backendJsonRequest<Settings>('/vm/' + encodeURIComponent(name) + '/backups', {
                headers, body, method: body ? 'PUT' : 'GET', cache: 'no-store', errorMessage: 'Backup settings unavailable.',
            })
            setSettings(response)
            setVersion(value => value + 1)
            if (body) setMessage('Saved. Refresh snapshot history to see new recovery points.')
        } catch (error) {
            setSettings(undefined)
            setMessage(error instanceof Error ? error.message : 'Refresh before retrying.')
        } finally { setBusy(false) }
    }, [name, org])
    useEffect(() => { void load() }, [load])
    const size = settings?.size
    const policy = settings?.policy
    return <section className='my-3 grid gap-2 border-y border-ui-border py-3'>
        <div className='flex flex-wrap items-center gap-3'>
            <h3 className='font-semibold'>Daily backups · {settings ? policy?.enabled ? 'On' : 'Off' : 'Unavailable'}</h3>
            <button type='button' className={button} disabled={busy} onClick={() => void load()}>Check settings</button>
        </div>
        {message && <p role='status'>{message}</p>}
        {settings && <div key={version}>
            <p>{policy?.note} {policy?.last_success && 'Last success · ' + new Date(policy.last_success).toLocaleString()}</p>
            <details>
                <summary className='cursor-pointer py-2 text-ui-primary'>Schedule and retention</summary>
                <p>Daily snapshots include credentials. On running VMs, unsaved writes may be lost during recovery.
                    Restore from the list below after shutdown. Older daily copies rotate after a new copy is verified.
                    Disabling keeps existing copies. VM deletion may remove both snapshots and archives.</p>
                <form className='mt-2 grid justify-items-start gap-2' onSubmit={event => {
                    event.preventDefault()
                    const data = new FormData(event.currentTarget)
                    void load(JSON.stringify({ action: 'policy', identity: settings.identity, confirmation: data.get('confirm'),
                        enabled: data.has('enabled'), archive: data.has('archive'), retention: Number(data.get('keep')) }))
                }}>
                    <label><input type='checkbox' name='enabled' defaultChecked={policy?.enabled} /> Back up every 24 hours</label>
                    <label>Keep <select className={field} name='keep' defaultValue={policy?.retention ?? 3}>
                        {[1, 3, 7].map(n => <option key={n}>{n}</option>)}
                    </select> daily copies per storage location</label>
                    {settings.archiveReady || policy?.archive ? <label>
                        <input type='checkbox' name='archive' defaultChecked={policy?.archive} /> Also archive on a separate filesystem
                        for operator recovery. Archives are captured independently of local snapshots.
                    </label> : null}
                    {!settings.archiveReady && <p>Separate archive unavailable. Check available space and host backup storage.</p>}
                    <label>Type {name} to confirm <input required className={field} name='confirm' autoComplete='off' /></label>
                    <button className={button} disabled={busy}>Save backup settings</button>
                </form>
            </details>
            {size && <details>
                <summary className='cursor-pointer py-2 text-ui-primary'>Grow memory or disk · {size.memory} GiB / {size.disk} GiB</summary>
                <p>Fully shut down first. Increases cannot be undone here. Existing snapshots with different settings
                    cannot be restored directly. Back up first. You may need to extend the guest filesystem.</p>
                <form className='mt-2 grid justify-items-start gap-2' onSubmit={event => {
                    event.preventDefault()
                    const data = new FormData(event.currentTarget)
                    void load(JSON.stringify({ action: 'increase', identity: settings.identity, confirmation: data.get('confirm'),
                        previousMemory: size.memory, previousDisk: size.disk,
                        memory: Number(data.get('memory')), disk: Number(data.get('disk')) }))
                }}>
                    {(['memory', 'disk'] as const).map(key => <label key={key}>New {key} in GiB <input type='number' required
                        name={key} min={size[key]} max={key === 'disk' ? 1024 : 128} defaultValue={size[key]} className={field} /></label>)}
                    <label>Type {name} to confirm <input required className={field} name='confirm' autoComplete='off' /></label>
                    <button className={button} disabled={busy || !settings.stopped}>Increase allocation</button>
                </form>
            </details>}
        </div>}
    </section>
}
