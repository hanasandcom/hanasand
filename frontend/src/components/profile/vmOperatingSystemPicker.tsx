'use client'

import { vmOperatingSystems } from '@/utils/vms/createOptions'
import VmOptionPicker from './vmOptionPicker'

export default function VmOperatingSystemPicker({ value, onChange, disabled, creatingVm = false }: { value: string, onChange: (value: string) => void, disabled: boolean, creatingVm?: boolean }) {
    return <VmOptionPicker value={value} onChange={onChange} disabled={disabled} label='Operating system'
        menuLabel='Operating systems' toggleDescriptions searchable columns={2} wide
        options={creatingVm ? vmOperatingSystems : vmOperatingSystems.filter(os => os.id !== 'puredarwin')} />
}
