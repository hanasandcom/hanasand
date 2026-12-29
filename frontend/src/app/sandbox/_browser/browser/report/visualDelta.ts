import type {BrowserReport} from './reportTypes'

export function pageImage(report: BrowserReport){
    // Stored captures are usually newest first. Older exports may be reversed.
    return report.captures?.filter(c=>c.kind!=='tool' && c.image && !c.frameQuality?.looksBlank)
        .sort((a,b)=>(Date.parse(b.capturedAt||'')||0)-(Date.parse(a.capturedAt||'')||0))[0]?.image
}

export function highlightChanges(before: Uint8ClampedArray,after: Uint8ClampedArray){
    const overlay=new Uint8ClampedArray(after.length)
    let changed=0
    for(let i=0;i<after.length;i+=4){
        // Ignore small JPEG and text antialiasing variations.
        if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))<36)continue
        changed++
        overlay[i]=255
        overlay[i+1]=92
        overlay[i+2]=42
        overlay[i+3]=195
    }
    return {overlay,percent:400*changed/after.length}
}
