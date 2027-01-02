import {createHash} from 'node:crypto'

function host(value: unknown) {
    if(typeof value!=='string')return ''
    try{
        const url=new URL(value)
        return /^https?:$/.test(url.protocol)?url.hostname.toLowerCase().replace(/\.$/,''):''
    }catch{return ''}
}

export function observedRelations(url: unknown,network: unknown){
    const destination=host(url)
    const files=new Set<string>()
    const hashes=new Set<string>()
    if(network && typeof network==='object' && 'downloads' in network && Array.isArray(network.downloads)){
        for(const item of network.downloads){
            const origin=host(item?.url)
            const count=item?.virusTotal?.flagged
            if(!origin||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(item.sha256))continue
            const hash=item.sha256.toLowerCase()
            if(Number.isSafeInteger(count)&&count>0)files.add(origin+' '+hash)
            else if(hashes.size<50)hashes.add(hash)
        }
    }
    return {destination,hashes:[...hashes],files:[...files].sort().slice(0,10)}
}

export function compareRelations(target: string, current: ReturnType<typeof observedRelations>|undefined, history: unknown[]){
    const label='Site links '+createHash('sha256').update(target).digest('hex').slice(0,16)
    if(!current?.destination)return {artifacts:[],changes:[]}
    const seen=new Set<string>()
    let previous=''
    for(const row of history){
        if(!Array.isArray(row))continue
        const saved=row.find(item=>item?.label===label)?.text
        if(typeof saved!=='string')continue
        const [destination,...files]=saved.split('\n')
        if(!previous)previous=destination
        for(const file of files)seen.add(file)
    }
    const changes: string[]=[]
    const canonical=(value: string)=>value.replace(/^www\./,'')
    if(previous && canonical(previous)!==canonical(current.destination))
        changes.push('Destination changed '+previous+' → '+current.destination)
    for(const file of current.files)if(!seen.has(file))changes.push('New flagged download from '+file.split(' ')[0])
    return {artifacts:[{type:'log',label,text:[current.destination,...current.files].join('\n')}],changes:[...new Set(changes)]}
}
