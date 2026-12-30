type Identity = {vmName: string, serviceName: string}

export function appKey(app: Identity) {
    return app.vmName + '/' + app.serviceName
}

export function appLink(app: Identity) {
    return '/applications?app=' + encodeURIComponent(appKey(app))
}

export function githubRoot(input: string) {
    const match = /^(?:https:\/\/github\.com\/)?([a-z0-9-]+)\/([a-z0-9_.-]+)\/?$/i.exec(input.trim())
    const name = match?.[2].replace(/\.git$/i, '')
    return match && name && !/^\.+$/.test(name) ? match[1] + '/' + name : ''
}
