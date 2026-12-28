export function modelPreviewInstruction(name: string, result: string) {
    return `The client opened the uploaded 3D model "${name}" in its interactive viewer. `
        + `Observed viewer result: ${result} Treat that result as authoritative. Report success only when it says it rendered; `
        + 'if rendering is unconfirmed, say so plainly. Do not call chart or scene generation tools.'
}
