type Reactions = { counts: Record<string, number>, mine: string[] }

export async function sendReactionOnce(sent: Set<string>, current: Reactions, emoji: string, post: () => Promise<unknown>) {
    if (sent.has(emoji) || current.mine.includes(emoji)) return
    sent.add(emoji)
    try {
        await post()
        return {
            counts: { ...current.counts, [emoji]: (current.counts[emoji] || 0) + 1 },
            mine: [...current.mine, emoji],
        }
    } catch (error) {
        sent.delete(emoji)
        throw error
    }
}
