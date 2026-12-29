import type { ShareRuntimeCapability } from '@/utils/share/runtimeCapabilities'
import { Rocket } from 'lucide-react'
import { Dispatch, SetStateAction } from 'react'

type DeployProps = {
    setTerminalOpen: Dispatch<SetStateAction<boolean>>
    terminalOpen: boolean
    capability: ShareRuntimeCapability
}

export default function Deploy({ setTerminalOpen, terminalOpen, capability }: DeployProps) {
    if (!capability.hasHttpSurface) {
        return null
    }

    const disabled = !capability.canDeploy
    const label = disabled ? 'Deploy unavailable' : terminalOpen ? 'Deployment open' : 'Deploy'
    const detail = disabled
        ? capability.reason
        : capability.evidence.length
            ? `Detected ${capability.evidence.slice(0, 2).join(', ')}${capability.evidence.length > 2 ? '...' : ''}.`
            : 'Hanasand will open the launch path with logs and recovery notes.'
    return (
        <button
            type='button'
            aria-label={disabled ? `Deployment unavailable: ${capability.reason}` : terminalOpen ? 'Deployment path is open' : 'Open deployment path with logs and rollback'}
            title={`${label} · ${detail}`}
            disabled={disabled}
            onClick={() => {
                if (!disabled) {
                    setTerminalOpen(true)
                }
            }}
            className='disabled:cursor-not-allowed disabled:opacity-50'
        >
            <Rocket />
        </button>
    )
}
