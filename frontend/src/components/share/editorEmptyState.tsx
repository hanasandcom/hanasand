import { Braces, ChevronDown, FileCode2, PanelsTopLeft, TerminalSquare } from 'lucide-react'

type EditorEmptyStateProps = {
    displayLineNumbers: boolean
    onInsertTemplate?: (value: string) => void
}

export function EditorEmptyState({ displayLineNumbers, onInsertTemplate }: EditorEmptyStateProps) {
    return (
        <div className={`pointer-events-none absolute inset-x-0 top-10 z-20 flex items-baseline gap-3 text-xs text-ui-muted ${displayLineNumbers ? 'pl-12' : 'pl-3'}`}>
            <span>Start typing</span>
            {onInsertTemplate && (
                <details className='pointer-events-auto relative group'>
                    <summary className='flex cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1.5 hover:bg-ui-raised hover:text-ui-text'>
                        Templates <ChevronDown className='size-3 group-open:rotate-180' />
                    </summary>
                    <div className='absolute top-full left-0 mt-1 grid w-40 rounded-lg border border-ui-border bg-ui-panel p-1 shadow-lg'>
                        {starterTemplates.map(({ icon: Icon, label, content }) => (
                            <button key={label} type='button' onClick={() => onInsertTemplate(content)}
                                className='flex items-center gap-2 rounded-md px-2 py-2 text-ui-text hover:bg-ui-raised'>
                                <Icon className='size-4' />{label}
                            </button>
                        ))}
                    </div>
                </details>
            )}
        </div>
    )
}

const starterTemplates = [
    {
        label: 'Minimal page',
        icon: PanelsTopLeft,
        content: `export default function Page() {
    const checks = ['Review the change', 'Run the build', 'Capture deploy notes']

    return (
        <main className="mx-auto grid min-h-screen max-w-3xl content-center gap-6 px-6 py-12">
            <p className="text-sm uppercase tracking-wide opacity-60">Reviewable starter</p>
            <h1 className="text-4xl font-semibold">Ship a small, verified change.</h1>
            <p className="text-base leading-7 opacity-70">
                Keep the first version intentionally small, then verify it before release.
            </p>
            <ul className="grid gap-2">
                {checks.map((check) => (
                    <li key={check}>- {check}</li>
                ))}
            </ul>
        </main>
    )
}
`,
    },
    {
        label: 'API handler',
        icon: Braces,
        content: `export async function GET() {
    return Response.json({
        ok: true,
        service: 'workspace-api',
        checked_at: new Date().toISOString(),
    })
}
`,
    },
    {
        label: 'Runbook',
        icon: TerminalSquare,
        content: `# Runbook

## Goal

Ship one small, reviewable change.

## Check Before

- Current behavior:
- Expected behavior:
- Files touched:

## Verify

- Build:
- Browser review:
- Rollback note:
`,
    },
    {
        label: 'Blank markdown',
        icon: FileCode2,
        content: `# Change Notes

## Intent

## Evidence

## Follow-up

`,
    },
]
