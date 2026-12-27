'use client'

import manageVM, { type VMAction } from '@/utils/vms/fetch/manage/manage'
import { LoaderCircle, Play, RefreshCcw, Pause } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { vmActionStyle } from './actionStyle'
import type { NotifyVmAction } from './vmActionFeedback'

const progress = { start: 'Starting', stop: 'Stopping', restart: 'Restarting' }

type Props = {
    vm: Pick<VM, 'name' | 'status' | 'can_manage' | 'instance_missing' | 'deleted_at' | 'delete_after'>
    onUpdated?: () => void
    onFeedback?: NotifyVmAction
    onPowerChanged?: (status: 'STOPPED' | 'RUNNING') => void
    showLabels?: boolean
}

export default function RestartButtons({ vm, onUpdated, onFeedback, onPowerChanged, showLabels = false }: Props) {
    const router = useRouter()
    const [loading, setLoading] = useState<VMAction | null>(null)
    const [pendingAction, setPendingAction] = useState<'start' | 'stop' | null>(null)
    const [hydrated, setHydrated] = useState(false)
    const status = (vm.status || '').toLowerCase()
    const isRunning = status === 'running'
    const isStarting = status === 'starting'
    const canManage = Boolean(vm.name)
    const disabled = vm.can_manage === false || Boolean(loading || pendingAction || isStarting) || !hydrated
        || Boolean(vm.deleted_at || vm.delete_after) || status === 'stopping'

    useEffect(() => {
        if (!pendingAction) return
        const reachedState = pendingAction === 'start'
            ? ['starting', 'running', 'frozen'].includes(status)
            : ['stopped', 'shut off'].includes(status)
        if (reachedState) {
            setPendingAction(null)
            return
        }
        const timeout = window.setTimeout(() => setPendingAction(null), 12000)
        return () => window.clearTimeout(timeout)
    }, [pendingAction, status])

    useEffect(() => {
        setHydrated(true)
    }, [])

    function handleClick(e: React.MouseEvent<HTMLDivElement, MouseEvent>) {
        e.preventDefault()
        e.stopPropagation()
    }

    async function handleAction(action: VMAction, clickedAt: number) {
        const feedbackKey = `vm-${vm.name}-${action}`
        if (!canManage) {
            onFeedback?.('This virtual machine is missing its instance name.', 'error', feedbackKey)
            return
        }
        setLoading(action)
        onFeedback?.(`${progress[action]} ${vm.name}…`, 'progress', feedbackKey)
        try {
            const response = await manageVM(vm.name, action, clickedAt)
            if (response.ok) {
                if (action === 'start' || action === 'stop') setPendingAction(action)
                onFeedback?.(response.message, 'success', feedbackKey)
                if (onPowerChanged) {
                    onPowerChanged(action === 'stop' ? 'STOPPED' : 'RUNNING')
                } else {
                    router.refresh()
                    onUpdated?.()
                }
            } else {
                onFeedback?.(response.message, 'error', feedbackKey)
            }
        } catch {
            onFeedback?.(`Unable to ${action} ${vm.name}. Check its status before trying again.`, 'error', feedbackKey)
        } finally {
            setLoading(null)
        }
    }

    if (!canManage || vm.can_manage === false || vm.instance_missing || vm.deleted_at || vm.delete_after) return null
    const buttonClass = `${vmActionStyle} ${showLabels ? 'w-9 px-0 sm:w-auto sm:px-2.5' : 'w-9 border-transparent bg-ui-panel'}`
    const starting = loading === 'start' || pendingAction === 'start' || isStarting
    const stopping = loading === 'stop' || pendingAction === 'stop'
    const busy = loading ?? (isStarting ? 'start' : pendingAction)

    function button(action: VMAction, label: string, title: string, Icon: typeof Play, color: string, spinning = loading === action) {
        return (
            <button
                type='button'
                aria-label={`${spinning ? progress[action] : label} ${vm.name}`}
                title={title}
                onClick={event => void handleAction(action, Math.round(performance.timeOrigin + event.timeStamp))}
                disabled={disabled}
                className={`${buttonClass} ${color}`}
            >
                {spinning ? <LoaderCircle aria-hidden='true' className='h-4 w-4 animate-spin' />
                    : <Icon aria-hidden='true' className='h-4 w-4' />}
                {showLabels && <span className='hidden sm:inline'>{label}</span>}
            </button>
        )
    }

    return (
        <div onClick={handleClick} className='flex min-w-0 flex-col items-end gap-2 rounded-md'>
            <div className='flex h-9 items-center justify-end gap-1'>
                {['stopped', 'offline', 'shut off', 'starting'].includes(status) && button(
                    'start', 'Start', starting ? 'Start requested' : 'Start VM', Play, 'text-ui-success', starting
                )}
                {isRunning && button('restart', 'Restart', 'Restart VM', RefreshCcw, 'text-ui-warning')}
                {isRunning &&
                    button('stop', 'Stop', 'Stop VM', Pause, 'text-ui-danger', stopping)}
            </div>
            <span className='sr-only' role='status' aria-live='polite'>{busy ? `${progress[busy]} ${vm.name}` : ''}</span>
        </div>
    )
}
