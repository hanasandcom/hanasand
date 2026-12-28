// Keep the prompt in memory and use the header's existing authenticated composer.
export const homeChat = new EventTarget()
export function openHomeChat(query: string) {
    homeChat.dispatchEvent(new CustomEvent('open', { detail: query.trim() }))
}
