import { useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import suggestVmSetup, { type VmSetupPlan } from '@/utils/vms/fetch/suggestVmSetup'

export function usePromptFlow(visible: boolean, id: string, name: string, setName: (name: string) => void) {
    const [step, setStep] = useState<'edit' | 'plan' | 'name' | 'submit'>('edit')
    const [skipped, setSkipped] = useState(false)
    const request = useRef(0)
    useEffect(() => {
        if (!visible) setStep('edit')
        return () => { request.current++ }
    }, [visible])
    useEffect(() => {
        if (visible && step === 'submit') {
            setStep('edit')
            const form = document.getElementById(id) as HTMLFormElement | null
            form?.requestSubmit()
        }
    }, [visible, step, id])

    async function generate(prompt: string, os: string, apply: (plan: VmSetupPlan) => void, fail: (message: string) => void) {
        const token = ++request.current
        setStep('plan')
        setSkipped(false)
        try {
            const plan = await suggestVmSetup(prompt, os, !name.trim())
            if (request.current !== token) return
            apply(plan)
            setSkipped(Boolean(plan.skippedHanasand))
            if (!name.trim()) setName(plan.suggestedName || '')
            // Keep Minecraft's explicit EULA review in the main form.
            setStep(plan.services.includes('minecraft-java') ? 'edit' : name.trim() ? 'submit' : 'name')
        } catch (error) {
            if (request.current !== token) return
            fail(error instanceof Error ? error.message : 'Unable to generate the setup.')
            setStep('edit')
        }
    }
    const panel = step === 'plan' ? <VmProgress text='Choosing an image, resources and software…' />
        : step === 'name' ? <form key='suggested-name' className='mx-auto grid w-full min-w-0 max-w-sm gap-4' onSubmit={event => {
            event.preventDefault()
            setStep('submit')
        }}>
            <label className='grid gap-2 font-semibold'>What should we call this VM?
                <input autoFocus required pattern='[a-z][a-z0-9-]{0,61}[a-z0-9]' maxLength={63}
                    title='Use lowercase letters, numbers and hyphens. Start with a letter and end with a letter or number.'
                    className='w-full min-w-0 rounded-lg border border-ui-border bg-ui-raised p-3 font-normal'
                    value={name} onFocus={event => event.target.select()} onChange={event => setName(event.target.value)} />
            </label>
            <button className='justify-self-end rounded-lg bg-ui-primary px-4 py-2 text-sm font-semibold text-ui-on-primary'>
                Create VM
            </button>
        </form> : null
    return { panel, generate, skipped, clear: () => setSkipped(false) }
}

export function VmProgress({ text }: { text: string }) {
    return <div role='status' className='flex items-center justify-center gap-3 py-6 text-sm'>
        <LoaderCircle className='size-5 shrink-0 animate-spin text-ui-primary' />{text}
    </div>
}
