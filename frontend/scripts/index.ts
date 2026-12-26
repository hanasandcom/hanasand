import { availableParallelism } from 'node:os'
import { contractTasks } from './contractTasks'
import { authOrganizationTasks } from './authOrganizationTasks'
import { dwmProductProgressTasks } from './dwmProductProgressTasks'
import { e2eTasks } from './e2eTasks'
import { otherUnitTasks } from './otherUnitTasks'
import { productTasks } from './productTasks'
import { tiTasks } from './tiTasks'
import { runTestTask } from './runTestTask'
import { parseOnly, shouldRunByDefault } from './taskSelection'

const tasks = [
    ...productTasks,
    ...contractTasks,
    ...authOrganizationTasks,
    ...dwmProductProgressTasks,
    ...tiTasks,
    ...otherUnitTasks,
    ...e2eTasks,
]
const selected = parseOnly(process.argv.slice(2))
const includeServer = process.env.RUN_SERVER_TESTS === '1'
const includePlaywright = process.env.RUN_E2E === '1' || process.env.RUN_PLAYWRIGHT === '1'
const runnable = tasks.filter(task => selected.size ? selected.has(task.id) : shouldRunByDefault(task, includeServer, includePlaywright))

if (!runnable.length) {
    throw new Error(`No frontend test tasks selected. Known tasks: ${tasks.map(task => task.id).join(', ')}`)
}

// Server and browser checks may share state. Keep those runs ordered.
const workers = runnable.some(task => task.requires) ? 1 : Math.min(12, availableParallelism(), runnable.length)
// Start the multi-second timeout checks early so they overlap the short tests.
if (workers > 1) {
    const slow = new Set(['article-fallback', 'shared-incident-feed'])
    runnable.sort((a, b) => Number(slow.has(b.id)) - Number(slow.has(a.id)))
}
const queue = runnable.values()
async function worker() {
    for (const task of queue) await runTestTask(task, workers > 1)
}

console.log(`Running ${runnable.length} frontend tasks with ${workers} worker(s).`)
const results = await Promise.allSettled(Array.from({ length: workers }, worker))
const failures = results.filter(result => result.status === 'rejected')
if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Frontend test tasks failed')
