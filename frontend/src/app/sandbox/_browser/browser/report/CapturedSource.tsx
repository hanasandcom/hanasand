import {useMemo,useState} from 'react'

// Tokenize as text. Never load a document, execute scripts or resolve references.
export function formatSource(html: string){
    const lines: string[]=[]
    let depth=0
    const push=(value: string,offset=0)=>lines.push('  '.repeat(Math.min(12,depth+offset))+value)
    for(const token of html.match(/<[^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>|[^<]+|</g)||[]){
        const tag=token.match(/^<(\/?)([\w:-]+)/)
        if(!tag){
            const text=token.trim()
            if(!text)continue
            if(text.startsWith('{')){
                try{push(JSON.stringify(JSON.parse(text),null,2));continue}catch{ /* Incomplete JSON remains text. */ }
            }
            push(text)
            continue
        }
        if(tag[1])depth=Math.max(0,depth-1)
        if(!tag[1] && token.length>96){
            push(tag[0])
            for(const attr of token.slice(tag[0].length,-1).match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)||[])push(attr,1)
            push('>')
        }else push(token)
        if(!tag[1] && !token.endsWith('/>') && !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(tag[2]))depth++
    }
    return lines.join('\n')
}

export function CapturedSource({html}: {html: string}){
    const [raw,setRaw]=useState(false)
    const formatted=useMemo(()=>formatSource(html),[html])
    return <>
        <div className='my-2 flex items-center justify-between text-xs text-ui-muted'>
            <span>HTML{html.length>=80000?' · first 80,000 characters':''}</span>
            <button type='button' onClick={()=>setRaw(!raw)} className='rounded-lg bg-ui-raised px-2 py-1 hover:text-ui-text'>{raw?'Format':'Raw'}</button>
        </div>
        <pre className='max-h-96 overflow-auto rounded-xl bg-ui-panel p-3 font-mono text-xs leading-5'>{raw?html:formatted.split('\n').map((line,i)=><span className='block min-w-max' key={i}><span className='mr-4 inline-block w-9 select-none text-right text-ui-muted opacity-60'>{i+1}</span><span className={/^\s*</.test(line)?'text-ui-success':/^\s*[\w:-]+=/.test(line)?'text-ui-muted':''}>{line}</span></span>)}</pre>
    </>
}

export function SourceDisclosure({html}: {html: string}){
    const [open,setOpen]=useState(false)
    return <details onToggle={event=>setOpen(event.currentTarget.open)}>
        <summary className='cursor-pointer text-xs'>Source code</summary>
        {open && <CapturedSource html={html}/>}
    </details>
}
