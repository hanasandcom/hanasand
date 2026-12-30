import Link from 'next/link'
import type {ReactNode} from 'react'
import {profilePath} from './relationships'

export function ProfileLink({value,children}: {value: string;children?: ReactNode}){
    const href=profilePath(value)
    return href?<Link className='min-w-0 hover:underline underline-offset-4' prefetch={false} href={href}>{children||value}</Link>:<>{children||value}</>
}
