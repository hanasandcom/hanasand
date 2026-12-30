import {local} from './localDraft'
import {getCookie} from 'hanasand/cookies'
import {aiClientRequest} from '@/utils/ai/client'
import {useSharedDraft} from './sharedDraft'
import {createFileList} from './promptPortalMessages'

export function useWebDraft(owner: string|null,chat: string,setText: (value: string) => void,setFiles: (files: FileList|null) => void){
    const key=owner && chat?JSON.stringify([owner,chat]):''
    return useSharedDraft<File>(key,{
        uuid:()=>crypto.randomUUID(),
        read:()=>local(key),
        write:async value=>{await local(key,value)},
        async request(suffix,body){
            if(getCookie('id')!==owner)throw new Error('Account changed')
            const response=await aiClientRequest('/ai/conversations/'+encodeURIComponent(chat)+'/draft'+suffix,
                body?{method:'PUT',body:JSON.stringify(body)}:{cache:'no-store'})
            if(!response.ok)throw new Error('Draft sync failed')
            return response.json()
        },
        async encode(file){
            const data=await new Promise<string>((resolve,reject)=>{
                const reader=new FileReader()
                reader.onerror=()=>reject(reader.error)
                reader.onload=()=>resolve(String(reader.result).split(',')[1])
                reader.readAsDataURL(file)
            })
            return {name:file.name,type:file.type,data}
        },
        async decode(ref,data){
            const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
            return new File([bytes],ref.name,{type:ref.type})
        },
        apply:({text,files})=>{setText(text);setFiles(createFileList(files))},
    })
}
