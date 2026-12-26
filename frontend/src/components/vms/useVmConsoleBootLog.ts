import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export function useVmConsoleBootLog() {
    const panel = useRef<HTMLPreElement>(null)
    const [output, setOutput] = useState('')
    const [error, setError] = useState('')
    const [expanded, setExpanded] = useState(false)
    const reset = useCallback(() => {
        setOutput('')
        setError('')
        setExpanded(false)
    }, [])

    useLayoutEffect(() => {
        if (panel.current) panel.current.scrollTop = panel.current.scrollHeight
    }, [output, expanded])

    return { panel, output, setOutput, error, setError, expanded, setExpanded, reset }
}
