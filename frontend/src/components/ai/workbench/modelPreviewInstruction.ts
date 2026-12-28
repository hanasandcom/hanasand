export function modelPreviewInstruction(name: string, result: string) {
    return `The client opened the uploaded 3D model "${name}" in its interactive viewer. `
        + `Observed viewer result: ${result} Treat that result as authoritative. Report success only when it says it rendered; `
        + 'if rendering is unconfirmed, say so plainly. Do not call chart or scene generation tools.'
}

export function viewerStatusOnly(prompt: string) {
    const request = prompt.trim().replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:preview|open|display|show|render|view)\b/i, '')
    if (request === prompt.trim()) return false
    const subject = request.replace(/\s+and\s+(?:tell me|confirm|report|check)\s+(?:whether|if|that)\s+it\s+(?:rendered|loaded|opened)(?: successfully)?[.!?]*$/i, '')
    return /^(?:\s+(?:the|my|a|this|that|it|file|uploaded|interactive|preview|of|3d|model|mesh|obj|stl|glb|gltf|step|iges|blend|[\w.-]+\.\w+))+[.!?]*$/i.test(subject)
}
