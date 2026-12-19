import type { VmGameServer, VmMinecraftServerType } from '@/utils/vms/createOptions'
import VmMinecraftAddonPicker from './vmMinecraftAddonPicker'
import VmMinecraftServerPicker from './vmMinecraftServerPicker'
import VmGameServerDetails from './vmGameServerDetails'

export default function VmGameSettings({ minecraft, game, serverType, addons, setAddons, onChange, disabled }: {
    minecraft: boolean
    game?: VmGameServer
    serverType: VmMinecraftServerType
    addons: string[]
    setAddons: (addons: string[]) => void
    onChange: (type: VmMinecraftServerType) => void
    disabled: boolean
}) {
    return <>
        {minecraft && <details className='mt-3'>
            <summary className='cursor-pointer text-sm text-ui-text'>Minecraft settings</summary>
            <VmMinecraftServerPicker value={serverType} onChange={onChange} disabled={disabled} />
            <VmMinecraftAddonPicker serverType={serverType} value={addons} onChange={setAddons} disabled={disabled} />
        </details>}
        {game && <details className='mt-3'>
            <summary className='cursor-pointer text-sm text-ui-text'>Game server details</summary>
            <VmGameServerDetails game={game} />
        </details>}
    </>
}
