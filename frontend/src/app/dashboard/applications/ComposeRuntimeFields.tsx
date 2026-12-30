import type { ComposePlan } from './composePlan'

export type ManagedPlan = {
    port: number, container: number, path: string, postgres: boolean, redis: boolean, publicHttp: boolean,
    cpu: number, memory: number, workers: number, volume: boolean, linkedPostgres: boolean, linkedRedis: boolean,
}
export function runtimeInput(form: HTMLFormElement, plan: ComposePlan, current?: ManagedPlan | null) {
    const data = new FormData(form)
    const variables = []
    for (let i = 0; i < 4; i++) {
        const key = String(data.get('key' + i) || '').trim()
        const value = String(data.get('value' + i) || '')
        if (key || value) variables.push({ key, value, secret: data.has('secret' + i) })
    }
    return {
        variables,
        plan: {
            port: current?.port ?? Number(plan.port), container: current?.container ?? Number(plan.container),
            path: current?.path ?? plan.path, redis: current?.redis ?? plan.redis, postgres: current?.postgres ?? plan.postgres,
            workers: current ? Number(data.get('workers')) : plan.workers, volume: current?.volume || data.has('volume'),
            cpu: Number(data.get('cpu')), memory: Number(data.get('memory')),
            publicHttp: data.has('publicHttp'), linkedPostgres: data.has('linkedPostgres'), linkedRedis: data.has('linkedRedis'),
        },
    }
}

const field = 'min-w-0 rounded-lg bg-ui-raised p-2'
export default function ComposeRuntimeFields({ managed, plan }: { managed: ManagedPlan | null, plan: ComposePlan }) {
    return <div className='grid gap-3 text-xs'>
        <p>Web and worker limits apply to each replica. Nginx and each built-in data service use up to 512 MiB and half a CPU.</p>
        <div className='flex flex-wrap gap-3'>
            <label>vCPU <select name='cpu' defaultValue={managed?.cpu ?? 0.5} className={field}>
                {[0.25,0.5,1,2].map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label>Memory (MiB) <select name='memory' defaultValue={managed?.memory ?? 512} className={field}>
                {[256,512,1024,2048].map(value => <option key={value}>{value}</option>)}
            </select></label>
            {managed ? <label>Workers <select name='workers' defaultValue={managed.workers} className={field}>
                {[0,1,2,3,4].map(value => <option key={value}>{value}</option>)}
            </select></label> : <span>Workers · {plan.workers}</span>}
        </div>
        <p>Managed workers run the same image with HANASAND_ROLE=worker. Web replicas receive HANASAND_ROLE=web.
            Only add workers if your image switches roles at startup. Workers have no published port.</p>
        <label><input name='volume' type='checkbox' disabled={managed?.volume} defaultChecked={managed?.volume}/>
            {' '}Share persistent /data across web replicas and workers. Once added, this volume stays attached.</label>
        {!(managed?.postgres ?? plan.postgres) && <label><input type='checkbox' name='linkedPostgres' defaultChecked={managed?.linkedPostgres}/>
            {' '}Connect this app’s existing managed PostgreSQL via DATABASE_URL</label>}
        {!(managed?.redis ?? plan.redis) && <label><input type='checkbox' name='linkedRedis' defaultChecked={managed?.linkedRedis}/>
            {' '}Connect this app’s existing managed Redis via REDIS_URL</label>}
        <p>Linked databases must already be running. Both roles can access their live data and Docker environment credentials.
            Back up data before connecting.</p>
        <details data-private>
            <summary className='cursor-pointer py-1 font-semibold'>Environment and secret files</summary>
            <p className='my-2'>Use APP_ names in uppercase. Secret files mount under /run/secrets/KEY and set KEY_FILE.
                Plain values appear in Docker inspect. Both roles receive the settings. Leave unused rows empty.
                Existing keys keep their type and value unless replaced. Up to 12 keys total.</p>
            {[0,1,2,3].map(i => <div key={i} className='my-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]'>
                <input className={field} aria-label={'Variable name ' + (i+1)} name={'key'+i}
                    pattern='APP_[A-Z][A-Z0-9_]{0,47}' placeholder='APP_KEY' autoComplete='off'/>
                <input className={field} aria-label={'Variable value ' + (i+1)} name={'value'+i}
                    type='password' placeholder='Value' autoComplete='new-password' maxLength={4096}/>
                <label className='self-center'><input type='checkbox' name={'secret'+i} defaultChecked/> Secret file</label>
            </div>)}
        </details>
        <label><input name='publicHttp' type='checkbox' defaultChecked={managed?.publicHttp ?? false}/>
            {' '}Managed copy only · Bind public HTTP on all VM interfaces. This can expose the port directly, outside the HTTPS gateway.
            Check firewall rules and authentication first. Leave off for loopback only.</label>
    </div>
}
