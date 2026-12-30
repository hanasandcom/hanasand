import {notFound} from 'next/navigation'
import {investigationDomain} from '@/components/ti/investigation'
import {DomainProfile} from '../../_browser/browser/report/DomainProfile'

export const metadata={robots:{index:false,follow:false}}
export default async function Site({params,searchParams}: {
    params: Promise<{host: string}>;searchParams: Promise<{compare?: string}>
}){
    const host=investigationDomain((await params).host)
    if(!host)notFound()
    return <DomainProfile key={host} host={host} compare={(await searchParams).compare==='1'}/>
}
