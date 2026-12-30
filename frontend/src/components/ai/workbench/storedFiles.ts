// Some WebKit stores accept ArrayBuffer but reject File in a write transaction.
type Bytes={bytes: ArrayBuffer;name: string;type: string;lastModified: number}
const buffers=new WeakMap<File,Bytes>()
export async function bufferFiles(files: File[]){
    await Promise.all(files.map(async file=>{
        if(!buffers.has(file))buffers.set(file,{
            bytes:await file.arrayBuffer(),name:file.name,type:file.type,lastModified:file.lastModified,
        })
    }))
}
export function packFiles<T extends {files: File[]}>(entry: T){
    return {...entry,files:entry.files.map(file=>buffers.get(file)??file)}
}
export function unpackFiles<T extends {files: File[]}>(entry: T): T{
    return {...entry,files:entry.files.map((value: File|Bytes)=>{
        if(value instanceof File)return value
        const file=new File([value.bytes],value.name,{type:value.type,lastModified:value.lastModified})
        buffers.set(file,value)
        return file
    })}
}
