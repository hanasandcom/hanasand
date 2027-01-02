import {FolderPlus} from 'lucide-react'
import Link from 'next/link'
import {exposureCase,type ExposureKind} from './exposure'

export function ExposureAction({company,kind,actor,date}: {
    company: string;kind: ExposureKind;actor?: string;date?: string
}){
    const href=exposureCase(company,kind,actor,date)
    if(!href)return null
    const label='Add to case · '+[company,actor,date].filter(Boolean).join(' · ')
    return <Link href={href} prefetch={false} referrerPolicy='no-referrer' aria-label={label} title={label}
        className='ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'>
        <FolderPlus size={15}/>
    </Link>
}
