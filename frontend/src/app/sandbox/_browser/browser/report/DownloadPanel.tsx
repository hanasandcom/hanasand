import {AlertTriangle,Check,ChevronDown,Copy,ExternalLink,File,FileArchive,FileCode2,FileImage,FileText} from 'lucide-react'
import {useState,useRef} from 'react'
import {ReportPanel} from './ReportComponents'
import type {BrowserReport} from './reportTypes'
import {fileWarning,savedDownloads,webHost} from './connectionData'

function size(bytes: number){
    if(bytes<1024)return bytes+' B'
    const mb=bytes>=1048576
    return (bytes/(mb?1048576:1024)).toFixed(1)+(mb?' MB':' KB')
}

function FileRow({file}: {file: ReturnType<typeof savedDownloads>[number]}){
    const code=useRef<HTMLElement>(null)
    const [copied,setCopied]=useState(false)
    const format=file.format||''
    const Icon=/PNG|GIF|JPEG|WebP/.test(format)?FileImage:/ZIP|Gzip|7-Zip|RAR/.test(format)?FileArchive:/PE|ELF|MZ|Script|Mach-O|WebAssembly/.test(format)?FileCode2:/HTML|PDF/.test(format)?FileText:File
    const hash=/^[a-f0-9]{64}$/i.test(file.sha256||'')?file.sha256:undefined
    const vt=file.virusTotal
    const scored=vt?.status==='known' && typeof vt.total==='number' && vt.total>0 && typeof vt.flagged==='number' && vt.flagged>=0 && vt.flagged<=vt.total
    const warning=fileWarning(file)
    const host=webHost(file.url)
    const pending=vt?.status==='checking'||file.hashStatus==='downloading'
    return <details className='group/file border-t border-ui-border text-xs first:border-t-0'>
        <summary className='flex cursor-pointer list-none items-center gap-2 py-3 text-ui-muted [&::-webkit-details-marker]:hidden'>
            <Icon className='size-4 shrink-0'/>
            <span className='grid min-w-0 flex-1 gap-1'>
                <bdi className='truncate text-sm font-medium text-ui-text' title={file.fileName}>{file.fileName||'Download'}</bdi>
                <span className='truncate'>{[format,typeof file.bytes==='number'?size(file.bytes):'',host].filter(Boolean).join(' · ')}</span>
            </span>
            {warning && <AlertTriangle className='size-4 text-ui-warning' aria-label={warning}/>}
            {scored && <span className={'whitespace-nowrap tabular-nums '+(vt?.flagged?'text-ui-warning':'text-ui-muted')} title='VirusTotal detections'>VT {vt?.flagged}/{vt?.total}</span>}
            <ChevronDown className='size-4 shrink-0 group-open/file:rotate-180'/>
        </summary>
        <div className='grid gap-2 pb-3 pl-6 text-ui-muted'>
            {warning && <span className='text-ui-warning'>{warning}</span>}
            {file.url && <bdi className='max-h-20 overflow-auto'>{file.url}</bdi>}
            {hash ? <div className='flex min-w-0 items-center gap-2'>
                <div className='grid min-w-0 flex-1 gap-1'>SHA-256<code ref={code} className='select-all [overflow-wrap:anywhere] text-ui-text'>{hash}</code></div>
                <button type='button' className='p-2 hover:text-ui-text' aria-label={copied?'Copied':'Copy SHA-256'} title='Copy SHA-256' onClick={async()=>{
                    try{await navigator.clipboard.writeText(hash);setCopied(true);setTimeout(()=>setCopied(false),1600)}
                    catch{if(code.current)window.getSelection()?.selectAllChildren(code.current)}
                }}>{copied?<Check size={15}/>:<Copy size={15}/>}</button>
            </div>: <span>{pending?'Incomplete download':file.hashStatus||'Hash unavailable'}</span>}
            {hash && <a className='flex w-fit items-center gap-1 hover:text-ui-text' href={'https://www.virustotal.com/gui/file/'+hash} target='_blank' rel='noopener noreferrer'>
                VirusTotal · {scored?vt?.flagged+'/'+vt?.total:pending?'Check unfinished':vt?.status==='unknown'?'Hash not found':'No verdict'}<ExternalLink size={13}/>
            </a>}
        </div>
    </details>
}

export function DownloadPanel({report}: {report: BrowserReport}){
    const files=savedDownloads(report)
    return <ReportPanel title='Downloads' count={files.length} manual>
        {files.map((file,i)=><FileRow key={file.id||i} file={file}/>)}
    </ReportPanel>
}
