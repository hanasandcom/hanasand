import type { VmProvisionOptions } from './provisionOnHost.ts'

const servicePackages: Partial<Record<NonNullable<VmProvisionOptions['services']>[number], string[]>> = {
    nodejs: ['nodejs_22'],
    sqlite: ['sqlite'],
    python: ['python3', 'python3Packages.pip'],
    bun: ['bun'],
    rust: ['rustc', 'cargo'],
    ruby: ['ruby'],
    cpp: ['gcc', 'gnumake'],
    java: ['jdk21'],
    go: ['go'],
    php: ['php'],
}

const serviceOptions: Partial<Record<NonNullable<VmProvisionOptions['services']>[number], string[]>> = {
    postgresql: ['services.postgresql.enable = true;'],
    mysql: ['services.mysql.enable = true;', 'services.mysql.package = pkgs.mariadb;'],
    redis: ['services.redis.servers.hanasand.enable = true;'],
    docker: ['virtualisation.docker.enable = true;'],
    nginx: ['services.nginx.enable = true;', 'services.nginx.virtualHosts."_".default = true;'],
    website: ['services.nginx.enable = true;', 'services.nginx.virtualHosts."_".default = true;', 'services.nginx.virtualHosts."_".root = "/etc/hanasand-site";'],
}

export const nixosSupportedServices = Object.keys(servicePackages).concat(Object.keys(serviceOptions)) as NonNullable<VmProvisionOptions['services']>[number][]

export function nixosSupportsService(service: string) {
    return nixosSupportedServices.includes(service as NonNullable<VmProvisionOptions['services']>[number])
}

function nixString(value: string) {
    return JSON.stringify(value).replace(/\$\{/g, '\\${')
}

export function nixosSetupModule(options: Pick<VmProvisionOptions, 'services' | 'aptPackages' | 'websiteHtml'>) {
    const services = [...new Set(options.services || [])]
    const packages = new Set<string>()
    for (const service of services) for (const pkg of servicePackages[service] || []) packages.add(pkg)
    for (const pkg of options.aptPackages || []) {
        if (!/^[A-Za-z0-9][A-Za-z0-9+._-]{0,127}$/.test(pkg)) throw new Error('Invalid Nix package attribute.')
        packages.add(pkg)
    }
    const packageExprs = [...packages].map(pkg => `pkgs.${pkg.split('.').map(segment => JSON.stringify(segment)).join('.')}`).join(' ')
    const declarations = [...new Set(services.flatMap(service => serviceOptions[service] || []))]
    const site = services.includes('website') && options.websiteHtml
        ? `environment.etc."hanasand-site/index.html".text = ${nixString(options.websiteHtml)};`
        : ''
    return `{ pkgs, ... }: {
  environment.systemPackages = with pkgs; [ ${packageExprs} ];
  ${declarations.join('\n  ')}
  ${site}
}\n`
}

const flake = `{
  description = "Pinned Hanasand NixOS 26.05 VM";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/cd4ea8d57de1";
  outputs = { nixpkgs, ... }: {
    nixosConfigurations.hanasand-nixos-vm = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [ ./configuration.nix ];
    };
  };
}\n`

const lock = `{
  "nodes": {
    "nixpkgs": {
      "locked": {
        "lastModified": 1792503283,
        "narHash": "sha256-vhe2jyvRCgufWPqDuDq1S3t3ypE+ka46IFutV02xKso=",
        "owner": "NixOS",
        "repo": "nixpkgs",
        "rev": "cd4ea8d57de16f4810bc5f14207bac45fbf19f67",
        "type": "github"
      },
      "original": {
        "owner": "NixOS",
        "ref": "cd4ea8d57de1",
        "repo": "nixpkgs",
        "type": "github"
      }
    },
    "root": { "inputs": { "nixpkgs": "nixpkgs" } }
  },
  "root": "root",
  "version": 7
}\n`

export function nixosProvisionCommand(options: Pick<VmProvisionOptions, 'services' | 'aptPackages' | 'websiteHtml'>) {
    const encode = (value: string) => Buffer.from(value).toString('base64')
    const module = encode(nixosSetupModule(options))
    return `set -eu
printf '%s' '${encode(flake)}' | base64 -d > /etc/nixos/flake.nix
printf '%s' '${encode(lock)}' | base64 -d > /etc/nixos/flake.lock
printf '%s' '${module}' | base64 -d > /etc/nixos/hanasand-services.nix
if ! grep -q 'hanasand-services.nix' /etc/nixos/configuration.nix; then
  sed -i '/^{[[:space:]]*$/a\\  imports = [ ./hanasand-services.nix ];' /etc/nixos/configuration.nix
fi
nixos-rebuild switch --flake /etc/nixos#hanasand-nixos-vm --option experimental-features 'nix-command flakes'
`
}
