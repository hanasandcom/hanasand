import {getDomain} from 'tldts'
import {serviceForHost} from './connectionData'

export type Sample={
    id: string;resultId: string;startedAt: string;host: string;vt?: string;uq?: string
    files: string[];scripts: string[];redirects: string[]
}
const root=(host: string)=>getDomain(host,{allowPrivateDomains:true})
const emptyHash='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const ignored=new Set(['accounts.google.com','login.microsoftonline.com','appleid.apple.com','consent.google.com'])
function redirects(site: Sample){
    return site.redirects.filter(h=>root(h)&&root(h)!==root(site.host)&&!serviceForHost(h)&&!ignored.has(h))
}

export function campaigns([anchor,...history]: Sample[]){
    const groups=new Map<string,Map<string,Sample>>()
    if(!anchor||!root(anchor.host))return groups
    const files=new Set(anchor.files)
    const scripts=new Set(anchor.scripts)
    const via=new Set(redirects(anchor))
    for(const site of history){
        if(!root(site.host)||root(site.host)===root(anchor.host))continue
        const file=site.files.find(h=>h!==emptyHash&&files.has(h))
        const script=site.scripts.find(h=>h!==emptyHash&&scripts.has(h))
        const redirect=script&&redirects(site).find(h=>via.has(h))
        const reason=file?'Flagged file · '+file:redirect?'Redirect via '+redirect+' · Script '+script:''
        if(!reason)continue
        const hosts=groups.get(reason)??new Map<string,Sample>()
        if(!hosts.has(site.host))hosts.set(site.host,site)
        groups.set(reason,hosts)
    }
    return groups
}

export function riskChanges(samples: Sample[]){
    const last=new Map<string,number>()
    const events: {site: Sample;notes: string[]}[]=[]
    let files: string[]|undefined
    for(const site of [...samples].reverse()){
        if(site.host!==samples[0].host)continue
        const notes: string[]=[]
        for(const [name,label] of [['VirusTotal',site.vt],['urlquery',site.uq]]){
            if(!name||!label||!/^\d+(?:\/\d+)?$/.test(label))continue
            const value=Number(label.split('/')[0])
            const before=last.get(name)
            if(before!==value)notes.push(name+' flags · '+(before===undefined?'':before+' → ')+value)
            last.set(name,value)
        }
        if(site.files.some(hash=>!files?.includes(hash)))notes.push('New flagged download')
        files=site.files
        if(notes.length)events.push({site,notes})
    }
    return events.reverse()
}
