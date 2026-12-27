import { expect, test } from 'bun:test'
import { isVmServiceAvailableOnOs, vmOperatingSystems } from '../src/utils/vms/createOptions'

test('NixOS remains offered with only its implemented service installers', () => {
    expect(vmOperatingSystems.map(os => os.id)).toContain('nixos-26.05')
    expect(isVmServiceAvailableOnOs('nginx', 'nixos-26.05')).toBe(true)
    expect(isVmServiceAvailableOnOs('codex-cli', 'nixos-26.05')).toBe(false)
    expect(isVmServiceAvailableOnOs('minecraft-java', 'nixos-26.05')).toBe(false)
})

test('application and game installers follow their supported distributions', () => {
    expect(isVmServiceAvailableOnOs('codex-cli', 'ubuntu-24.04')).toBe(true)
    expect(isVmServiceAvailableOnOs('codex-desktop', 'ubuntu-24.04-desktop')).toBe(true)
    expect(isVmServiceAvailableOnOs('codex-desktop', 'debian-13')).toBe(false)
    expect(isVmServiceAvailableOnOs('minecraft-java', 'rocky-9')).toBe(true)
    expect(isVmServiceAvailableOnOs('game-terraria', 'ubuntu-24.04')).toBe(true)
    expect(isVmServiceAvailableOnOs('game-terraria', 'fedora-44')).toBe(false)
})
