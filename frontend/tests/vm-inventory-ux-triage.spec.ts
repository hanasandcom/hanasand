import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()

test('vm inventory exposes explicit safe and destructive actions', async () => {
    const vmRow = await readFile(path.join(root, 'src/components/profile/vm.tsx'), 'utf8')

    expect(vmRow).toContain('data-vm-primary-action')
    expect(vmRow).toContain('Open details')
    expect(vmRow).toContain('router.push(`/vm/${vm.name}`)')
    const powerButtons = '<RestartButtons vm={vm} onFeedback={onFeedback} onPowerChanged={onPowerChanged} />'
    expect(vmRow).toContain('aria-label={`Open ${name} console`}')
    expect(vmRow).not.toContain('>VM</span>')
    expect(vmRow).toContain(powerButtons)

    expect(vmRow).toContain('More actions')
    expect(vmRow).toContain('className={`${vmActionStyle} w-full justify-start px-3 text-ui-text`}')
    expect(vmRow).toContain('triggerClassName={`${vmActionStyle} w-full justify-start px-3 text-ui-primary`}')
    const menuStart = vmRow.indexOf('<FloatingActionMenu')
    const menuEnd = vmRow.indexOf('</FloatingActionMenu>', menuStart)
    const menu = vmRow.slice(menuStart, menuEnd)
    expect(menuStart).toBeGreaterThan(-1)
    expect(menu).toContain('<VMConnectLocally')
    expect(menu).toContain('<VMSudoPassword')
    expect(menu).not.toContain('<RestartButtons')
    expect(menu).not.toContain('Open details')
    expect(vmRow.indexOf(powerButtons)).toBeLessThan(menuStart)
    expect(vmRow.indexOf('Open details')).toBeLessThan(menuStart)
    expect(vmRow).toContain('<AddToOrganization vm={vm} onAdded={update} onFeedback={onFeedback} />')
    expect(vmRow).toContain('Delete VM')
    expect(vmRow).toContain('deleteVM(vm.name, confirmation)')
    expect(vmRow).toContain('<FloatingActionMenu')
    expect(vmRow).toContain('data-vm-menu-keep-open')
    expect(vmRow.indexOf('<FloatingActionMenu')).toBeLessThan(vmRow.indexOf('Delete VM'))

    expect(vmRow).not.toContain('useKeyPress')
    expect(vmRow).not.toContain('keys[\'shift\']')
    expect(vmRow).not.toContain('select-none hover:border-ui-danger')
    expect(vmRow).not.toContain('onClick={handleClick}')
})
