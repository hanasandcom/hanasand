import { useEffect, useState, type ReactNode } from 'react'

function Panel({ visible, children }: { visible: boolean, children: ReactNode }) {
    const [mounted, setMounted] = useState(visible)
    useEffect(() => {
        if (visible) return setMounted(true)
        if (!mounted) return
        const timer = setTimeout(() => setMounted(false), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320)
        return () => clearTimeout(timer)
    }, [visible, mounted])
    return <div inert={!visible} className={'grid min-w-0 grid-cols-1 motion-safe:transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(.22,1,.36,1)] origin-top ' +
        (visible ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 motion-safe:transform-[translateY(-5px)_scale(.98)]')}>
        <div className='min-h-0 min-w-0 overflow-clip'>{(visible || mounted) && children}</div>
    </div>
}

export function BrowserTransition({ compact, tabs, children }: { compact: boolean, tabs: ReactNode, children: ReactNode }) {
    return <div className='w-full min-w-0'>
        <Panel visible={compact}>{tabs}</Panel>
        <Panel visible={!compact}>{children}</Panel>
    </div>
}
