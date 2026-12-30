import { useState } from 'react'

export function runtimeValues(form: FormData) {
    if (!form.has('runtimeService')) return undefined
    const values = form.getAll('runtimeValue')
    return {
        service: form.get('runtimeService'),
        values: Object.fromEntries(form.getAll('runtimeKey').map((key,index)=>[String(key),values[index]])),
    }
}

const field = 'min-w-0 rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-ui-text'

export default function RuntimeSecrets() {
    const [keys,setKeys] = useState<string[]>([])
    return <section className='grid gap-2 col-span-full min-w-0' data-private>
        <button data-toggle-secrets type='button' className='justify-self-start text-ui-text' aria-expanded={!!keys.length}
            onClick={()=>setKeys(keys.length ? [] : [''])}>{keys.length ? 'Remove runtime secrets' : '+ Runtime secrets'}</button>
        {!!keys.length && <>
            <p className='text-xs'>The service and VM administrators can read these values. Save below to reuse.</p>
            <input className={field} required name='runtimeService' aria-label='Compose service' placeholder='Compose service, e.g. web'
                pattern='[a-zA-Z0-9][a-zA-Z0-9_.\-]{0,62}'/>
            {keys.map((key,index)=><div className='grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2' key={index}>
                <input className={field} aria-label={'Variable '+(index+1)} name='runtimeKey' placeholder='API_KEY'
                    required pattern='[A-Z][A-Z0-9_]{0,63}' value={key}
                    onChange={event=>{
                        const next = event.target.value
                        event.target.setCustomValidity(keys.some((name,i)=>i!==index && name===next) ? 'Choose a unique variable name.' : '')
                        setKeys(keys.map((name,i)=>i===index ? next : name))
                    }}/>
                <input className={field} name='runtimeValue' aria-label={'Value '+(index+1)} data-runtime-secret required
                    type='password' autoComplete='new-password' maxLength={4096} placeholder='Value'/>
            </div>)}
            <div className='flex flex-wrap gap-3'>
                {keys.length<20 && <button type='button' onClick={()=>setKeys([...keys,''])}>+ Add variable</button>}
                {keys.length>1 && <button type='button' onClick={()=>setKeys(keys.slice(0,-1))}>Remove last</button>}
            </div>
        </>}
    </section>
}
