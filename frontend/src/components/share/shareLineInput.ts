// The restricted share endpoint echoes complete commands and has no PTY.
export function shareLineInput(write: (text: string) => void, submit: (line: string) => void) {
    let line = ''
    function erase() {
        if (!line) return
        line = Array.from(line).slice(0, -1).join('')
        write('\b \b')
    }
    return (data: string) => {
        if (data.startsWith('\x1b')) return
        const input = data.length > 1 ? data.replace(/[\r\n]+/g, ' ') : data
        for (const char of input) {
            if (char === '\r' || char === '\n') {
                const command = line.trim()
                if (line) write('\x1b[u\x1b[J')
                line = ''
                if (command) submit(command + '\r')
            } else if (char === '\b' || char === '\x7f') {
                erase()
            } else if (char === '\x03' || char === '\x15') {
                while (line) erase()
            } else if (char >= ' ') {
                if (!line) write('\x1b[s')
                line += char
                write(char)
            }
        }
    }
}
