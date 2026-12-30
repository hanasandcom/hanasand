import { cloudflareSetup } from './cloudflareSetup'
import { useState } from 'react'
import { Copy, Globe, RefreshCw, Trash2 } from 'lucide-react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'

type Domain = { hostname: string, token: string, active: boolean, reason: string | null, checked_at: string | null }
type List = { domains: Domain[], addresses: string[] }
const button = 'inline-flex items-center gap-2 rounded-md bg-ui-raised px-3 py-2 disabled:opacity-50'

export default function CustomDomains({path, target}: {path: string, target: string}) {
    const [list, setList] = useState<List>()
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState('')
    const [host, setHost] = useState('')
    async function update(action = 'list', hostname = '') {
        if (busy || (action === 'remove' && !window.confirm('Stop serving '+hostname+'? Remove its DNS records too.'))) return
        setBusy(true)
        setMessage('')
        const errorMessage = 'Could not update domains. Refresh and try again.'
        try {
            if (action !== 'list') {
                const remove = action === 'remove'
                const response = await backendJsonRequest<{reason?: string}>(path+(remove ? '/'+encodeURIComponent(hostname) : ''), {
                    method:remove ? 'DELETE' : 'POST', errorMessage,
                    ...(remove ? {} : {body:JSON.stringify({action,hostname}), headers:{'Content-Type':'application/json'}}),
                })
                if (action === 'add') setHost('')
                setMessage(response.reason || (remove ? 'Mapping removed.' : 'Added. Set both DNS records below.'))
            }
            setList(await backendJsonRequest<List>(path,{errorMessage,cache:'no-store'}))
        } catch (err) { setMessage(err instanceof Error ? err.message : errorMessage) }
        finally { setBusy(false) }
    }
    function record(label: string,value: string) {
        return <div className='flex min-w-0 flex-wrap items-center gap-2'>
            <span className='wrap-anywhere'>{label}</span><code className='wrap-anywhere'>{value}</code>
            <button type='button' aria-label={'Copy '+label} className={button} onClick={async ()=>{
                try { await navigator.clipboard.writeText(value); setMessage('Copied '+label) }
                catch { setMessage('Select and copy the displayed value.') }
            }}><Copy size={14}/></button>
        </div>
    }
    return <details onToggle={e=>{if (e.currentTarget.open && !list) void update()}}>
        <summary className='cursor-pointer py-2 font-semibold'><Globe className='mr-2 inline' size={16}/>Use your own domain</summary>
        <div className='grid min-w-0 gap-3'>
            <form className='flex flex-wrap gap-2' onSubmit={e=>{e.preventDefault();void update('add',host)}}>
                <input className='min-w-0 grow rounded-lg bg-ui-raised p-2' required maxLength={240} value={host}
                    placeholder='shop.example.com' aria-label={'Custom domain for '+target} onChange={e=>setHost(e.target.value)}/>
                <button disabled={busy} className={button}>Add domain</button>
            </form>
            <button type='button' className={button+' w-fit'} disabled={busy} onClick={()=>void update()}>
                <RefreshCw size={14}/>Refresh domains</button>
            {list?.domains.map(d=><section className='grid min-w-0 gap-3 rounded-lg border border-ui-border p-3' key={d.hostname}>
                <strong className='wrap-anywhere'>{d.hostname} · {d.active ? 'DNS verified' : 'Pending verification'}</strong>
                {!d.active && <details>
                    <summary className='cursor-pointer py-2 font-semibold'>Set up Cloudflare DNS</summary>
                    <p>For an unused hostname, run the downloaded Python 3 script locally. It asks for your zone ID and a scoped DNS token,
                        checks existing records and shows a preview before creating missing records. Your token stays off Hanasand.</p>
                    <button type='button' className={button} onClick={()=>{
                        const link = document.createElement('a')
                        link.download = 'hanasand-dns.py'
                        link.href = URL.createObjectURL(new Blob([cloudflareSetup(d.hostname,d.token,target)],{type:'text/plain'}))
                        link.click()
                        setTimeout(()=>URL.revokeObjectURL(link.href),1000)
                    }}>Download Cloudflare setup</button>
                    <code className='block py-2'>python3 hanasand-dns.py</code>
                    <p>For root domains with existing records use the A record below.</p>
                </details>}
                <p>Keep the TXT record in place. Point the hostname directly at Hanasand with DNS proxying off.</p>
                {record('TXT _hanasand.'+d.hostname,d.token)}
                {record('CNAME '+d.hostname,target)}
                {list.addresses.map(ip=><div key={ip}>{record('Alternative A record for a root domain',ip)}</div>)}
                <p>Use either CNAME or A. Remove any A or AAAA records pointing elsewhere. DNS changes can take time.</p>
                {d.reason && <p>{d.reason} {d.checked_at && new Date(d.checked_at).toLocaleString()}</p>}
                <div className='flex flex-wrap items-center gap-2'>
                    <button className={button} disabled={busy} onClick={()=>void update('verify',d.hostname)}>Verify DNS</button>
                    {d.active && <>
                        <button className={button} disabled={busy} onClick={()=>void update('https',d.hostname)}>Check HTTPS</button>
                        <a className='underline' href={'https://'+d.hostname} target='_blank' rel='noopener noreferrer'>Visit website ↗</a>
                    </>}
                    <button className={button} disabled={busy} onClick={()=>void update('remove',d.hostname)}><Trash2 size={14}/>Remove</button>
                </div>
                {d.active && <p>The first HTTPS request starts certificate issuance. Allow a minute and check again.</p>}
            </section>)}
            <p role='status'>{busy ? 'Checking…' : message}</p>
        </div>
    </details>
}
