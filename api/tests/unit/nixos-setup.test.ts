import { expect, test } from 'bun:test'
import { nixosProvisionCommand, nixosSetupModule } from '../../src/utils/vms/nixosSetup.ts'

test('NixOS setup generates pinned declarative package and service configuration', () => {
    const module = nixosSetupModule({ services: ['nodejs', 'nginx', 'postgresql'], aptPackages: ['ripgrep', 'neovim-unwrapped'] })
    expect(module).toContain('pkgs."nodejs_24"')
    expect(module).toContain('pkgs."ripgrep"')
    expect(module).toContain('pkgs."neovim-unwrapped"')
    expect(module).toContain('services.nginx.enable = true;')
    expect(module).toContain('services.postgresql.enable = true;')
    expect(module).not.toContain('apt-get')
    const websiteModule = nixosSetupModule({ services: ['nginx', 'website'], aptPackages: [] })
    expect(websiteModule.match(/services\.nginx\.enable = true;/g)).toHaveLength(1)
    expect(websiteModule.match(/services\.nginx\.virtualHosts\."_"\.default = true;/g)).toHaveLength(1)
    const command = nixosProvisionCommand({ services: ['nginx'], aptPackages: [] })
    expect(command).toContain('nixos-rebuild switch --flake /etc/nixos#hanasand-nixos-vm')
    const flakeData = command.match(/printf '%s' '([^']+)' \| base64 -d > \/etc\/nixos\/flake\.nix/)
    expect(flakeData).not.toBeNull()
    expect(Buffer.from(flakeData![1], 'base64').toString()).toContain('modules = [ ./configuration.nix ./hanasand-services.nix ];')
    expect(command).not.toContain("sed -i '/^{[[:space:]]*$/a")
    const lockData = command.match(/printf '%s' '([^']+)' \| base64 -d > \/etc\/nixos\/flake\.lock/)
    expect(lockData).not.toBeNull()
    expect(Buffer.from(lockData?.[1] || '', 'base64').toString()).toContain('cd4ea8d57de16f4810bc5f14207bac45fbf19f67')
    expect(command).toContain('hanasand-services.nix')
})

test('NixOS website content is escaped inside the generated Nix string', () => {
    const module = nixosSetupModule({ services: ['website'], aptPackages: [], websiteHtml: '<h1>${unsafe}</h1>\n' })
    expect(module).toContain('<h1>\\${unsafe}</h1>\\n')
    expect(module).toContain('services.nginx.virtualHosts."_".root')
})

test('NixOS package attributes reject shell syntax', () => {
    expect(() => nixosSetupModule({ services: [], aptPackages: ['ripgrep;touch /tmp/bad'] })).toThrow('Invalid Nix package attribute.')
})
