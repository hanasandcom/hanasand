// Only shortcut an explicit, bare starter request. Custom specifications still need the model.
export function starterRequest(prompt: string) {
    const request = prompt.trim().replace(/^(?:(?:please|pls|can you|can u|could you)\s+)*/i, '')
    const project = /^(?:create|make|start|scaffold) (?:a |an )?(?:new )?(?:next\.?js )?project\b/i.exec(request)
    if (!project) return false
    return /^(?:,? (?:and |then )?(?:open|show|launch) (?:its |the |a )?(?:terminal|console|shell)(?: for it)?)?[.!?]*$/i
        .test(request.slice(project[0].length))
}
