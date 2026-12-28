// Empty files and directory roots are valid cached results.
export function missingWorkspaceContent(cache: Record<string, string>, key: string) {
    return !Object.hasOwn(cache, key)
}
