import {investigationTerm} from './investigation'

export type ExposureKind='report'|'impersonation'|'claim'
type Params=Pick<URLSearchParams,'get'>

// Only copy public terms into a reviewable draft. No source URLs, raw text or report IDs.
export function exposureFields(company: string,kind: string,actor?: string|null,date?: string|null){
    const subject=investigationTerm(company)
    if(!subject||!['claim','report','impersonation'].includes(kind))return
    const name=kind==='claim'?investigationTerm(actor):''
    if(kind==='claim'&&!name)return
    const day=date&&/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&
        new Date(date).toISOString().slice(0,10)===date?date:''
    return {subject,kind,name,day}
}

export function exposureCase(company: string,kind: ExposureKind,actor?: string,date?: string){
    const row=exposureFields(company,kind,actor,date)
    if(!row)return ''
    const params=new URLSearchParams({investigate:row.subject,exposure:row.kind,draft:'case'})
    if(row.name)params.set('claimant',row.name)
    if(row.day)params.set('observed',row.day)
    return '/cases?'+params
}

export function exposureDraft(params?: Params|null){
    if(!params||params.get('source')||params.get('alert'))return
    const row=exposureFields(params.get('investigate')||'',params.get('exposure')||'',params.get('claimant'),params.get('observed'))
    if(!row)return
    const {subject,name,day,kind}=row
    const label=name?'Unverified claim by '+name:kind==='impersonation'?'Possible impersonation':'Company report'
    const link=name?'/activity?'+new URLSearchParams({company:subject,actor:name}):'/ti/'+encodeURIComponent(subject)
    return {subject,summary:[subject,label,day].filter(Boolean).join(' · ')+'\n'+link}
}

// Require an explicit reference to this organization. Generic phishing, lookalike
// keywords and shared sectors do not establish who was impersonated.
export function describesImpersonation(company: string,title: string,detail?: string){
    const name=investigationTerm(company).toLowerCase()
    if(name.length<3)return false
    const escaped=name.replace(/[.()]/g,'\\$&')
    const pattern=new RegExp('(?:\\b(?:impersonat(?:es?|ed|ing)|impersonation of|posing as|masquerading as|spoofing|fake|counterfeit) +'+escaped+
        '(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}.-])'+escaped+' +(?:impersonation|lookalike|spoofing)\\b)','iu')
    return [title,detail].some(text=>text&&!/\b(?:no|never|not|without|denies|unrelated|false positive|debunked)\b/i.test(text)&&pattern.test(text))
}
