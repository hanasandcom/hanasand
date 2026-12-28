import { UvmHelp } from './uvmPanelHelp'
import { publicRuntimeValue } from '@/utils/publicRuntimeConfig'

export const SCANNER_SERVICES_PAUSED = publicRuntimeValue('NEXT_PUBLIC_SCANNER_SERVICES_PAUSED') !== 'false'

export default function ScannerPauseNotice({ paused, reason }: { paused: boolean, reason: string | null }) {
    if (!paused) return null
    const detail = reason === 'pending_disk_expansion'
        ? 'Scanner execution is paused until disk capacity is expanded.'
        : reason === 'operator_disabled'
            ? 'Engine health is reported separately. Execution is disabled by the operator.'
            : 'Scanner API readiness could not be checked. Execution stays disabled until the API reports its status.'
    const message = reason === 'pending_disk_expansion'
        ? 'Scanner services paused pending disk expansion.'
        : reason === 'operator_disabled'
            ? 'Scanner execution is paused by the operator.'
            : 'Scanner API readiness is unavailable.'
    return <aside role='status' className='flex items-center justify-between gap-3 rounded-md border border-ui-warning/40 bg-ui-warning/10 px-3 py-2 text-sm text-ui-text'>
        <span>{message}</span>
        <UvmHelp label='Scanner service status' text={detail} />
    </aside>
}
