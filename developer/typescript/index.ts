export type Probe = {port:number, healthPath:string}
export type Status = {
    vm:string, branch:string, environment:'staging'|'production', config:Probe|null,
    revision:string|null, status:string|null, updatedAt:string|null
}

export class Delivery {
    readonly #token:string
    constructor(token:string) {
        if (!/^hdeploy_[a-f0-9]{64}$/.test(token)) throw Error('Invalid deployment token format')
        this.#token = token
    }
    async #request<T>(method:string, body?:unknown):Promise<T> {
        const response = await fetch('https://hanasand.com/api/backend/ai/delivery', {
            method, redirect:'error', cache:'no-store', headers:{
                Authorization:'Bearer '+this.#token, 'Content-Type':'application/json',
            }, body:body ? JSON.stringify(body) : undefined, signal:AbortSignal.timeout(900000),
        })
        if (!response.ok) throw Error('Delivery returned HTTP '+response.status+'. Check history before retrying.')
        return response.json() as Promise<T>
    }
    status() { return this.#request<Status>('GET') }
    configure(probe:Probe) { return this.#request<{config:Probe}>('PUT',probe) }
    clear() { return this.#request<{config:null}>('DELETE') }
    deploy(revision:string) {
        if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Expected a full commit ID')
        return this.#request<{deploymentId:string,status:string,revision:string}>('POST',{revision})
    }
}
