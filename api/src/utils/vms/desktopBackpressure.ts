export function createDesktopBackpressureRelay<T>(options: {
    send: (frame: T) => boolean
    sizeOf: (frame: T) => number
    waitForDrain: () => Promise<boolean>
    isOpen: () => boolean
    pause: () => void
    resume: () => void
    pauseAtBytes?: number
    resumeAtBytes?: number
}) {
    const queue: Array<{ frame: T, bytes: number }> = []
    const pauseAtBytes = options.pauseAtBytes ?? 2 * 1024 * 1024
    const resumeAtBytes = options.resumeAtBytes ?? 512 * 1024
    let queuedBytes = 0
    let paused = false
    let closed = false
    let ending = false
    let pumping: Promise<void> | undefined

    const pause = () => {
        if (paused) return
        paused = true
        options.pause()
    }

    const resume = () => {
        if (!paused || queuedBytes > resumeAtBytes || closed) return
        paused = false
        options.resume()
    }

    const flush = async () => {
        while (queue.length && !closed) {
            const item = queue[0]
            if (!options.send(item.frame)) {
                pause()
                if (!await options.waitForDrain() || !options.isOpen()) {
                    close()
                    break
                }
                continue
            }
            queue.shift()
            queuedBytes -= item.bytes
            resume()
        }
        if (!queue.length && ending) close()
    }

    const pump = () => {
        if (pumping) return pumping
        pumping = flush().finally(() => {
            pumping = undefined
            if (queue.length && !closed) void pump()
        })
        return pumping
    }

    const close = () => {
        if (closed) return
        closed = true
        queue.length = 0
        queuedBytes = 0
    }

    return {
        push(frame: T) {
            if (closed || ending) return Promise.resolve()
            const bytes = options.sizeOf(frame)
            queue.push({ frame, bytes })
            queuedBytes += bytes
            if (queuedBytes >= pauseAtBytes) pause()
            return pump()
        },
        end(frame: T) {
            if (closed || ending) return Promise.resolve()
            ending = true
            const bytes = options.sizeOf(frame)
            queue.push({ frame, bytes })
            queuedBytes += bytes
            if (queuedBytes >= pauseAtBytes) pause()
            return pump()
        },
        close,
    }
}

export function createDesktopInputQueue(options: {
    write: (data: Buffer) => boolean
    pause: () => void
    resume: () => void
    maxQueuedBytes?: number
}) {
    const queue: Buffer[] = []
    const maxQueuedBytes = options.maxQueuedBytes ?? 4 * 1024 * 1024
    let queuedBytes = 0
    let blocked = false
    let closed = false

    const pause = () => {
        if (blocked) return
        blocked = true
        options.pause()
    }
    return {
        push(data: Buffer) {
            if (closed) return
            if (queue.length || blocked) {
                if (queuedBytes + data.length > maxQueuedBytes) throw new Error('Desktop input is backpressured')
                queue.push(data)
                queuedBytes += data.length
                pause()
                return
            }
            if (!options.write(data)) pause()
        },
        drain() {
            if (closed) return
            const wasBlocked = blocked
            blocked = false
            while (queue.length) {
                const data = queue[0]
                if (options.write(data)) {
                    queue.shift()
                    queuedBytes -= data.length
                    continue
                }
                queue.shift()
                queuedBytes -= data.length
                pause()
                return
            }
            if (wasBlocked) options.resume()
        },
        close() {
            const wasBlocked = blocked
            closed = true
            queue.length = 0
            queuedBytes = 0
            if (wasBlocked) options.resume()
        },
    }
}
