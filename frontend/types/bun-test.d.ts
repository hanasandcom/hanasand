
interface ImportMeta {
  readonly dir: string
}

declare const Bun: {
  file(path: string | URL): { text(): Promise<string> }
  sleep(milliseconds: number): Promise<void>
  spawnSync(command: string[], options?: { cwd?: string; env?: NodeJS.ProcessEnv }): {
    exitCode: number
    stdout: Uint8Array
    stderr: Uint8Array
  }
}
