import {Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Globe2, Mail, MapPin, Moon, Snowflake, Sun, Thermometer, Wind, ArrowUpRight} from 'lucide-react'

type Row = [string,string]
export function parseCard(content: string){
    if(content.length>2800) return
    const [head,summary,fields,extra]=content.trim().split(/\n\n+/)
    const title=/^\*\*([^*\n]{1,90})\*\*$/.exec(head)?.[1]
    if(!title||!summary||!fields||extra||summary.length>520||/[<>[\]]/.test(summary)) return
    const rows: Row[]=[]
    for(const line of fields.split('\n')){
        const match=/^- \*\*([^:*]{1,32}):\*\* (.{1,220})$/.exec(line)
        if(!match||rows.length>=8||/[<>[\]]/.test(line))return
        rows.push([match[1],match[2]])
    }
    return {title,summary,rows}
}

function publicURL(value?: string) {
    if(!value||!URL.canParse(value)) return
    const url=new URL(value)
    if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname))return url
}

function sky(text: string,night: boolean){
    if(/snow|sleet/i.test(text))return Snowflake
    if(/thunder/i.test(text))return CloudLightning
    if(/drizzle|rain|shower/i.test(text))return CloudRain
    if(/fog|mist/i.test(text))return CloudFog
    if(/overcast/i.test(text))return Cloud
    if(/cloud/i.test(text))return CloudSun
    return night?Moon:Sun
}

export function AnswerCard({card,favicon}: {card: NonNullable<ReturnType<typeof parseCard>>,favicon?: string}){
    const {title,summary,rows}=card
    const get=(name: string)=>rows.find(([k])=>k.toLowerCase()===name)?.[1]
    const site=publicURL(get('website')), source=publicURL(get('source'))
    const temp=get('temperature')
    const Icon=sky(summary,!!get('observed')?.match(/(?:0[7-9]|1[01]):\d+ PM|0[1-5]:\d+ AM/))
    const link='inline-flex min-w-0 items-center gap-2 rounded-full bg-ui-text/5 px-3 py-2 text-xs hover:bg-ui-text/10'
    const actions: Row[]=[],facts: Row[]=[]
    for(const row of rows){
        const [k,v]=row
        if((k==='Source'&&source)||(k==='Temperature'&&temp))continue
        if((k==='Website'&&site)||(k==='Email'&&/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(v))||k==='Location') actions.push(row)
        else facts.push(row)
    }
    return <div className='w-full max-w-lg py-2'>
        <section aria-label={title} className={'overflow-hidden rounded-3xl border border-ui-border p-5 text-sm [overflow-wrap:anywhere] '+(temp?'bg-linear-to-br from-sky-500/15 via-ui-panel to-ui-panel':'bg-ui-panel')}>
            <div className='flex items-center gap-3'>
                {site && <span className='relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ui-text/10 text-xl font-semibold'>
                    {title[0]}{favicon && <img alt='' referrerPolicy='no-referrer' loading='lazy' className='absolute inset-0 size-full bg-ui-panel object-contain p-1.5'
                        src={favicon} onError={e=>{e.currentTarget.hidden=true}}/>}
                </span>}
                <div className='min-w-0 flex-1'><h3 className='text-lg font-semibold tracking-tight'>{title}</h3>
                    {temp && <div className='mt-1 text-4xl font-medium tracking-tight'>{temp}</div>}
                </div>
                {temp && <Icon size={56} strokeWidth={1.4} className='text-sky-400'/>}
            </div>
            <p className='mt-2 leading-6 text-ui-muted'>{summary}</p>
            {!!facts.length && <dl className='mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-4 border-t border-ui-border pt-3'>
                {facts.map(([key,value],i)=>{
                    const Mark=key==='Wind'?Wind:key==='Humidity'?Droplets:key==='Feels like'?Thermometer:null
                    return <div key={i}><dt className='flex items-center gap-1 text-xs text-ui-muted'>{Mark && <Mark size={13}/>}{key}</dt>
                        <dd className='mt-1 font-medium tabular-nums'>{value}</dd></div>
                })}
            </dl>}
            {!!actions.length && <div className='mt-4 flex flex-wrap gap-2'>{actions.map(([k,v],i)=>{
                const Mark=k==='Email'?Mail:k==='Website'?Globe2:MapPin
                const href=k==='Email'?'mailto:'+v:k==='Website'?site?.href:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(v)
                return <a key={i} className={link} href={href} target='_blank' rel='noopener noreferrer'><Mark className='shrink-0' size={14}/>{k==='Website'?site?.hostname:v}</a>
            })}</div>}
            {source && <a className='mt-4 inline-flex items-center gap-1 text-xs text-ui-muted hover:text-ui-text' href={source.href} target='_blank' rel='noopener noreferrer'>{source.hostname}<ArrowUpRight size={12}/></a>}
        </section>
    </div>
}
