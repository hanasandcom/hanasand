import {bufferFiles,packFiles,unpackFiles} from './storedFiles'
import type {Saved} from './sharedDraft'
export async function local(key: string, value?: Saved<File>,retry=true): Promise<Saved<File>|undefined> {
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
        const open=indexedDB.open('hanasand.private-drafts',1)
        open.onupgradeneeded=()=>open.result.createObjectStore('drafts')
        open.onsuccess=()=>resolve(open.result)
        open.onerror=()=>reject(open.error)
    })
    try{
        return await new Promise<Saved<File>|undefined>((resolve,reject)=>{
            const tx=db.transaction('drafts',value?'readwrite':'readonly',{durability:'strict'})
            const store=tx.objectStore('drafts')
            const read=value?undefined:store.get(key)
            if(value)store.put(packFiles(value),key)
            tx.oncomplete=()=>resolve(read?.result?unpackFiles(read.result):undefined)
            tx.onabort=()=>reject(tx.error)
        })
    }catch(error){
        if(!retry||!value?.files.length||!(error instanceof DOMException)||error.name!=='UnknownError')throw error
        await bufferFiles(value.files)
        return local(key,value,false)
    }finally{db.close()}
}
