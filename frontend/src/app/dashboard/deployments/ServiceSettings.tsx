import Link from 'next/link'
import { useState } from 'react'
import { aiClientRequest } from '@/utils/ai/client'
import { runtimeValues } from './RuntimeSecrets'

type Props = {
    conversationId: string, vmName: string, environment: string, repositoryId: string,
    branch: string, github: boolean, name: string
}
type Settings = {variable_names?: string[], service?: string, expires?: string, last_result?: string}

export default function ServiceSettings({github, name, ...scope}: Props) {
    const [settings, show] = useState<Settings>()
    const [pending, setPending] = useState(false)
    const [error, message] = useState('')
    const [token, reveal] = useState('')
    const label = name + ' (' + scope.branch + ') on ' + scope.vmName + ' · ' + scope.environment
    async function update(action: string, form?: HTMLFormElement | null) {
        if (pending) return
        if (action==='save' && form) {
            const keys = new FormData(form).getAll('runtimeKey')
            if (new Set(keys).size!==keys.length) return message('Use each variable name once.')
            for (const field of form.querySelectorAll<HTMLInputElement>('input[name^="runtime"]')) {
                if (!field.reportValidity()) return
            }
        }
        const variables = action === 'save' && form ? runtimeValues(new FormData(form)) : undefined
        if (action === 'save' && !variables) return message('Add runtime secrets above first.')
        const question = action === 'save' ? 'Replace all saved variables for ' + label +
            '? Every future private deployment here can read them, including updates from branch contributors.'
            : action === 'issue' ? 'Replace the current CI token for ' + label + '? This allows deployments using saved secrets.'
                : action === 'forget' ? 'Remove stored values for ' + label + '? Running containers keep their environment.'
                    : action === 'revoke' ? 'Revoke CI access for ' + label + '? In-flight builds may finish.' : ''
        if (question && !window.confirm(question)) return
        message('')
        reveal('')
        setPending(true)
        try {
            const send = (kind: string) => aiClientRequest('/ai/service-settings', {method:'POST',
                body:JSON.stringify({...scope, action:kind, variables:kind==='save' ? variables : undefined, consent:!!question})})
            const response = await send(action)
            const data = await response.json()
            if (!response.ok) return message(data.error || 'Check your service settings.')
            if (action==='save') {
                form?.querySelector<HTMLButtonElement>('[data-toggle-secrets]')?.click()
            }
            if (data.token) {
                reveal(data.token)
                const current = await send('inspect')
                if (!current.ok) throw Error()
                show((await current.json()).settings)
            } else show(data.settings)
        } catch { message('Refresh settings to confirm the result.') }
        finally { setPending(false) }
    }
    const button = 'w-fit rounded bg-ui-raised px-3 py-2 text-ui-text disabled:opacity-50'
    return <details data-private className='col-span-full min-w-0' onToggle={event=>{
        if (event.currentTarget.open) void update('inspect')
        else reveal('')
    }}>
        <summary className='cursor-pointer font-semibold text-ui-text'>Saved variables and deployment access</summary>
        <div className='mt-3 grid gap-3 text-xs'>
            <p className='break-all'>{label}</p>
            {settings && <>
                <p>{settings.variable_names?.length ? 'Saved for ' + settings.service + ' · ' + settings.variable_names.join(', ')
                    : 'No saved variables.'}</p>
                <p>Saved values apply automatically to this private target. One-time values replace the entire set for one launch.</p>
                <div className='flex flex-wrap gap-2'>
                    <button type='button' className={button} disabled={pending} onClick={e=>void update('save',e.currentTarget.form)}>
                        Save variables entered above
                    </button>
                    {settings.variable_names?.length ? <button className={button} type='button'
                        disabled={pending} onClick={()=>void update('forget')}>Forget variables</button> : null}
                </div>
                {github && <>
                    <p>CI access lasts 30 days. Deploy once manually before using CI. Only the current GitHub branch head can run.</p>
                    {settings.expires && <p>Expires {new Date(settings.expires).toLocaleString()} · {settings.last_result || 'No runs'}</p>}
                    <div className='flex flex-wrap gap-2'>
                        <button className={button} type='button' disabled={pending} onClick={()=>void update('issue')}>
                            {settings.expires ? 'Rotate CI token' : 'Create CI token'}
                        </button>
                        {settings.expires && <button type='button' className={button}
                            disabled={pending} onClick={()=>void update('revoke')}>Revoke token</button>}
                        <Link prefetch={false} className='underline self-center'
                            href='/delivery-kit.zip' download>Download SDKs, Actions and Terraform</Link>
                    </div>
                </>}
            </>}
            {token && <label>Copy this token now. It is shown only once.
                <input type='password' readOnly className='block w-full p-2' value={token} onFocus={e=>e.target.select()} />
                <button type='button' className={button} onClick={()=>void navigator.clipboard.writeText(token)
                    .then(()=>reveal('')).catch(()=>message('Select the token to copy manually.'))}>Copy and hide</button>
            </label>}
            <button type='button' className={button} disabled={pending} onClick={()=>void update('inspect')}>Refresh settings</button>
            {error && <p role='alert'>{error}</p>}
        </div>
    </details>
}
