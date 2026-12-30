'use client'
import {Activity, Bookmark, Check, Copy, FolderPlus, Globe2, Radar, Search, Sparkles, Workflow} from 'lucide-react'
import {useState} from 'react'
import Link from 'next/link'
import {openHomeChat} from '@/components/header/homeChat'
import {indicator, investigationDomain, investigationTerm} from './investigation'

type Props={
    source: 'sandbox'|'ti'|'search'
    value: string
    close?: () => void
    counts?: {requests: number;screenshots: number;downloads: number}
}

export function InvestigationLinks({source,value,close,counts}: Props){
    const [copied,setCopied]=useState('')
    const term=indicator(value)||(source==='ti'?investigationTerm(value):'')
    if(!term)return null
    const domain=investigationDomain(term)
    const encoded=encodeURIComponent(term)
    const evidence=source==='sandbox'?'&source=sandbox'+(counts?'&requests='+counts.requests+'&screenshots='+counts.screenshots+'&downloads='+counts.downloads:''):''
    const links=[
        ...(source!=='ti'?[{href:'/ti/'+encoded,label:'Threat search',Icon:Radar}]:[]),
        ...(domain && source!=='sandbox'?[{href:'/sandbox?domain='+encoded,label:'Open in sandbox',Icon:Globe2}]:[]),
        {href:'/findings?q='+encoded,label:'Related findings',Icon:Search},
        {href:'/watchlists?term='+encoded+'#watchlist-editor',label:'Review watchlist',Icon:Bookmark},
        {href:'/cases?investigate='+encoded+evidence,label:'Draft case',Icon:FolderPlus},
        ...(domain?[
            {href:'/automation?setup=health&domain='+domain,label:'Health check',Icon:Activity},
            {href:'/automation?setup=sandbox&domain='+domain,label:'Monitor changes',Icon:Workflow},
        ]:[]),
    ]
    const style='grid size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text focus-visible:outline-2'
    const ai=domain?'Run Sandbox on https://'+domain+'/':'Review existing evidence for '+term
    return <nav aria-label={'Investigate '+term} className='flex flex-wrap items-center gap-0.5 py-1'>
        {links.map(({href,label,Icon})=><Link key={href} href={href} title={label} aria-label={label} onClick={close} prefetch={false} referrerPolicy='no-referrer' className={style}><Icon size={16}/></Link>)}
        <button type='button' aria-label='Ask AI' title={ai} className={style} onClick={()=>{close?.();openHomeChat(ai)}}><Sparkles size={16}/></button>
        <button type='button' aria-label='Copy indicator' title='Copy indicator' className={style} onClick={async()=>{
            try{await navigator.clipboard.writeText(term);setCopied(term);setTimeout(()=>setCopied(''),1400)}
            catch{window.prompt('Copy indicator',term)}
        }}>{copied===term?<Check size={16}/>:<Copy size={16}/>}</button>
    </nav>
}
