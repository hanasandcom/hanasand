import { spawn } from 'node:child_process'
import type { TestTask } from './testTask'

export function runTestTask(task: TestTask, groupOutput = false) {
    return new Promise<void>((resolve, reject) => {
        const title = `\n[frontend:test] ${task.title}`
        if (!groupOutput) console.log(title)
        const [command, ...args] = task.command
        const child = spawn(command, args, {
            cwd: process.cwd(),
            env: { ...process.env, ...(task.env || {}) },
            stdio: groupOutput ? ['inherit', 'pipe', 'pipe'] : 'inherit',
        })

        const output: Buffer[] = []
        child.stdout?.on('data', (chunk: Buffer) => output.push(chunk))
        child.stderr?.on('data', (chunk: Buffer) => output.push(chunk))
        child.on('error', reject)
        child.on('close', (code) => {
            if (groupOutput) console.log(title + '\n' + Buffer.concat(output).toString())
            if (code === 0) {
                resolve()
                return
            }
            reject(new Error(`${task.id} failed with exit code ${code}`))
        })
    })
}
