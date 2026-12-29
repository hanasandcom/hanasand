import { Dispatch, RefObject, SetStateAction, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { handleEditorKeyDown } from './editorKeybindings'
import { EditorEmptyState } from './editorEmptyState'
import { useEditorLineNavigation } from './editorLineNavigation'

type EditorProps = {
    codeRef: RefObject<HTMLPreElement | null>
    editingContent: string
    handleChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
    onCursorChange: (selectionStart: number, selectionEnd: number, content: string) => void
    onEditingChange: (editing: boolean) => void
    setClickedWord: (word: string) => void
    displayLineNumbers: boolean
    syntaxHighlighting: boolean
    setError: Dispatch<SetStateAction<string | boolean | null>>
    onInsertTemplate?: (value: string) => void
}

export default function Editor({
    codeRef,
    editingContent,
    handleChange,
    onCursorChange,
    onEditingChange,
    setClickedWord,
    displayLineNumbers,
    setError,
    onInsertTemplate,
}: EditorProps) {
    const [history, setHistory] = useState<string[]>([])
    const [historyIndex, setHistoryIndex] = useState(-1)
    const lineNumberRef = useRef<HTMLDivElement | null>(null)
    const editingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const inputRef = useRef<HTMLTextAreaElement | null>(null)
    const lines = editingContent.split(/\r?\n/)
    useEditorLineNavigation({ editingContent, inputRef })

    function handleWordClick(e: React.MouseEvent<HTMLTextAreaElement>) {
        const textarea = e.currentTarget
        const cursorPos = textarea.selectionStart
        setClickedWord(getTokenAtPosition(textarea.value, cursorPos))
    }

    function handleSelection(e: React.SyntheticEvent<HTMLTextAreaElement>) {
        const textarea = e.currentTarget
        const selected = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd).trim()
        onCursorChange(textarea.selectionStart, textarea.selectionEnd, textarea.value)
        if (selected) {
            setClickedWord(selected)
        }
    }

    function handleEditorChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
        handleChange(e)
        onEditingChange(true)
        onCursorChange(e.currentTarget.selectionStart, e.currentTarget.selectionEnd, e.currentTarget.value)
        if (editingTimeoutRef.current) {
            clearTimeout(editingTimeoutRef.current)
        }
        editingTimeoutRef.current = setTimeout(() => onEditingChange(false), 1400)
    }

    function getTokenAtPosition(value: string, cursorPos: number) {
        const left = value.slice(0, cursorPos)
        const right = value.slice(cursorPos)
        const leftWord = left.match(/[A-Za-z_$][\w$-]*$/)?.[0] ?? ''
        const rightWord = right.match(/^[A-Za-z_$][\w$-]*/)?.[0] ?? ''
        return leftWord + rightWord
    }

    function syncScroll(input: HTMLTextAreaElement) {
        const pre = codeRef.current?.parentElement
        if (pre) pre.style.transform = `translate(${-input.scrollLeft}px, ${-input.scrollTop}px)`
        if (lineNumberRef.current) lineNumberRef.current.style.transform = `translateY(${-input.scrollTop}px)`
    }

    useLayoutEffect(() => {
        if (inputRef.current) syncScroll(inputRef.current)
    }, [editingContent, displayLineNumbers, codeRef])

    useEffect(() => {
        function handleBeforeUnload(e: BeforeUnloadEvent) {
            e.preventDefault()
            setError('cmdw')
        }

        const hasUnsavedChanges = editingContent.trim().length > 0
        if (hasUnsavedChanges) {
            window.addEventListener('beforeunload', handleBeforeUnload)
        }

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload)
        }
    }, [editingContent])

    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    useEffect(() => {
        return () => {
            if (editingTimeoutRef.current) {
                clearTimeout(editingTimeoutRef.current)
            }
        }
    }, [])

    return (
        <main aria-label='Code editor' className='relative min-h-0 flex-1 w-full overflow-hidden rounded-lg border border-ui-border bg-ui-canvas'>
            {!editingContent && <EditorEmptyState onInsertTemplate={onInsertTemplate} />}
            <div className='hljs flex h-full min-w-0 font-mono text-sm leading-5'>
                {displayLineNumbers && (
                    <div aria-hidden='true' ref={lineNumberRef} className='h-fit shrink-0 select-none whitespace-pre px-3 pt-2 text-right text-ui-muted'>
                        {lines.map((_, index) => index + 1).join('\n')}
                    </div>
                )}
                <div className='relative min-w-0 flex-1 overflow-hidden'>
                    <pre aria-hidden='true' className='pointer-events-none absolute top-0 left-0 m-0 w-max whitespace-pre p-0 pt-2 font-mono text-sm leading-5'>
                        <code className='font-mono text-sm leading-5' ref={codeRef}>{editingContent}</code>
                    </pre>
                    <textarea
                        ref={inputRef}
                        aria-label='Workspace editor'
                        value={editingContent}
                        onChange={handleEditorChange}
                        onClick={handleWordClick}
                        onSelect={handleSelection}
                        onKeyUp={(e) => onCursorChange(e.currentTarget.selectionStart, e.currentTarget.selectionEnd, e.currentTarget.value)}
                        onScroll={event => syncScroll(event.currentTarget)}
                        wrap='off'
                        className={`absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent p-0 pt-2 font-mono text-sm leading-5 whitespace-pre text-transparent caret-ui-primary outline-none ${lines.length > 100 ? 'pb-[100vh]' : ''}`}
                        autoCapitalize='off'
                        autoComplete='off'
                        autoCorrect='off'
                        spellCheck={false}
                        onKeyDown={(event) => handleEditorKeyDown({
                            event,
                            editingContent,
                            handleChange,
                            history,
                            historyIndex,
                            setHistory,
                            setHistoryIndex
                        })}
                    />
                </div>
            </div>
        </main>
    )
}
