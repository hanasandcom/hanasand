export function vmActionPermissions(vm: { deleted_at?: unknown; delete_after?: unknown; can_rename?: boolean }, admin: boolean) {
    const active = !vm.deleted_at && !vm.delete_after
    const allowed = vm.can_rename === true
    return { can_rename: active && allowed, can_manage: active && (allowed || admin) }
}
