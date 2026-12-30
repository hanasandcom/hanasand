import {expect,test} from 'bun:test'
import {draftSession,type Saved} from '../src/components/ai/workbench/sharedDraft'
import {storedQueue} from '../src/components/ai/workbench/useStoredQueue'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'

function fixture(){
    const original={text:'draft',files:['image','pdf'],revision:'rev',base:'rev',dirty:false}
    let saved: Saved<string>=original
    let attempts=0
    const applied: string[]=[]
    const warnings: string[]=[]
    const session=draftSession<string>({
        uuid:()=> 'next',
        read:async()=>{if(++attempts===1)throw Error('storage');return saved},
        write:async value=>{saved=value},
        apply:value=>applied.push(value.text,...value.files),
        request:async()=>({revision:'rev',data:''}),
        encode:async()=>{throw Error()},decode:async()=>{throw Error()},
        warn:text=>warnings.push(text),
    })
    return {session,applied,warnings,saved:()=>saved}
}
test('transient read failure restores the text and attachments without a warning',async()=>{
    const {session,warnings,applied}=fixture()
    await Bun.sleep(650)
    session.close()
    expect(applied).toEqual(['draft','image','pdf'])
    expect(warnings).toEqual([])
})
test('new typing survives a failed restore',async()=>{
    const {session,applied,saved}=fixture()
    await Bun.sleep(5)
    session.edit({text:'new',files:[]})
    await session.sync()
    session.close()
    expect(applied).toEqual([])
    expect(saved().text).toBe('new')
})
test('queue retries opening storage after an initial failure',async()=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
    let opens=0
    try{
        Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{
            open(){opens++;throw Error('offline')}
        }})
        for(let i=0;i<2;i++)await expect(storedQueue('account')).rejects.toThrow('offline')
        expect(opens).toBe(2)
    }finally{
        if(previous)Object.defineProperty(globalThis,'indexedDB',previous)
        else Reflect.deleteProperty(globalThis,'indexedDB')
    }
})
test('device setup can recover without reloading the page',async()=>{
    let attempts=0
    const worker={postMessage(_: unknown,ports: MessagePort[]){ports[0].postMessage({publicJwk:{}});ports[0].close()}}
    const window={crypto,fetch,dispatchEvent(){},addEventListener(){},hanasandDeviceProof:undefined}
    const serviceWorker={register:async()=>{if(++attempts===1)throw Error('temporary');return {active:worker}},ready:Promise.resolve()}
    runInNewContext(readFileSync(new URL('../public/device-proof-client.js',import.meta.url),'utf8'),{
        window,navigator:{serviceWorker},document:{cookie:''},MessageChannel,TextEncoder,CustomEvent,Event,setTimeout,clearTimeout,
    })
    await Bun.sleep(450)
    expect(attempts).toBe(2)
    expect(window.hanasandDeviceProof).toBeDefined()
})

test('byte fallback preserves files across storage clones and further queue edits',async()=>{
    const {bufferFiles,packFiles,unpackFiles}=await import('../src/components/ai/workbench/storedFiles')
    const file=new File(['hello'],'letter.txt',{type:'text/plain',lastModified:42})
    await bufferFiles([file])
    const encoded=packFiles({files:[file],id:'42'})
    expect(encoded.files[0]).not.toBeInstanceOf(File)
    const restored=unpackFiles(structuredClone(encoded) as {files: File[];id: string})
    expect(restored.id).toBe('42')
    expect(restored.files[0].lastModified).toBe(42)
    expect(restored.files[0].name).toBe('letter.txt')
    expect(await restored.files[0].text()).toBe('hello')
    expect(packFiles(restored).files[0]).not.toBeInstanceOf(File)
})
