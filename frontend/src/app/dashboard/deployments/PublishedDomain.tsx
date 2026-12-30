import { useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { vmPublicServiceAddress, type VmPublicService } from '@/utils/vms/fetch/publicServices'
import { previewEndpoint } from '@/utils/toolHandoffs'

type Check = { hostname: string, status: number, checkedAt: string }

function interpretation(status: number) {
    if (status >= 200 && status < 300) return 'The public endpoint answered successfully.'
    if (status >= 300 && status < 400) return 'The endpoint redirects. Check the destination in a browser.'
    if (status === 401 || status === 403) return 'Access is restricted. Confirm that sign-in is required.'
    if (status === 404) return 'Check the app’s root path and hostname.'
    if (status >= 500) return 'Check the guest port, network binding and server logs.'
    return 'Review the response in your browser.'
}

export default function PublishedDomain({ route, path, canManage, created, vmHostname }: {
    route: VmPublicService, path: string, canManage: boolean, created: boolean, vmHostname: string,
}) {
    const [check, setCheck] = useState<Check>()
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState('')
    const url = previewEndpoint(route.name)
    if (route.type !== 'http' || !route.hostname || !url || url !== 'https://' + route.hostname + '/') {
        return <p className='wrap-anywhere'>{vmPublicServiceAddress(route, vmHostname) || 'No hostname'}
            {' · '}{route.type} · Guest port {route.port}</p>
    }

    async function verify() {
        setCheck(undefined)
        setNotice('')
        setBusy(true)
        try {
            const result = await backendJsonRequest<Check>(path + '/' + encodeURIComponent(route.id) + '/verify', {
                method: 'POST', body: '{}', cache: 'no-store', errorMessage: 'Check unavailable. Try again shortly.',
            })
            if (result.hostname !== route.hostname || !Number.isInteger(result.status)) throw Error('Refresh the route list.')
            setCheck(result)
        } catch (err) { setNotice(err instanceof Error ? err.message : 'Check unavailable.') }
        finally { setBusy(false) }
    }

    return <article className='grid min-w-0 gap-2 rounded-md border border-ui-border p-3'>
        {created && <p role='status'>Route saved. Allow time for the gateway to update, then verify HTTPS.</p>}
        <div className='flex flex-wrap items-center gap-2'>
            <a className='wrap-anywhere font-semibold underline' href={url} target='_blank' rel='noopener noreferrer'>
                {route.hostname} ↗
            </a>
            <span>HTTP · Guest port {route.port}</span>
        </div>
        <div className='flex flex-wrap gap-3 text-ui-primary'>
            {canManage && <button type='button' className='py-1' disabled={busy} onClick={verify}>
                {busy ? 'Checking public URL…' : 'Verify public HTTPS'}
            </button>}
            <button type='button' onClick={async () => {
                try {
                    await navigator.clipboard.writeText(url)
                    setNotice('Website address copied.')
                } catch { setNotice('Copy the address from the website link.') }
            }}>Copy URL</button>
        </div>
        {notice && <p role='status'>{notice}</p>}
        {check && <p role='status'>HTTPS · HTTP {check.status} · {new Date(check.checkedAt).toLocaleString()}
            {' · '}{interpretation(check.status)} This checks the public root path. Confirm the expected app opens.</p>}
        <details>
            <summary className='cursor-pointer'>Use your own domain</summary>
            <p className='mt-2 leading-5'>Hanasand serves the hostname above. A DNS alias alone won’t set up routing or a certificate
                for your domain. Use a reverse proxy that supports custom domains.</p>
            <ol className='list-decimal space-y-1 pl-4 leading-5'>
                <li>Add your domain at the proxy provider and follow its DNS verification instructions.</li>
                <li className='wrap-anywhere'>Set the HTTPS origin to {url} and use {route.hostname} for both the origin Host
                    header and TLS server name. Keep certificate verification enabled.</li>
                <li>Wait for the provider to issue your certificate. Open your own HTTPS address and check the app and redirects.</li>
                <li>Remove the proxy origin before releasing this Hanasand hostname.</li>
            </ol>
        </details>
    </article>
}
