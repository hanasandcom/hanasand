import type {BrowserReport} from './reportTypes'

export function pageImage(report: BrowserReport){
    // Stored captures are usually newest first. Older exports may be reversed.
    return report.captures?.filter(c=>c.kind!=='tool' && c.image && !c.frameQuality?.looksBlank)
        .sort((a,b)=>(Date.parse(b.capturedAt||'')||0)-(Date.parse(a.capturedAt||'')||0))[0]?.image
}

function location(left: number, top: number, changed: number){
    const horizontal=left>=changed*0.8?'left':left<=changed*0.2?'right':''
    const vertical=top>=changed*0.8?'top':top<=changed*0.2?'bottom':''
    if(horizontal && vertical)return ' in the '+vertical+' '+horizontal
    if(vertical)return ' in the '+vertical+' half'
    return horizontal?' on the '+horizontal:''
}

export function highlightChanges(before: Uint8ClampedArray,after: Uint8ClampedArray,width=after.length/4){
    const size=after.length/4
    if(!Number.isInteger(width)||width<=0||!size||size%width||before.length!==after.length)throw new Error('Invalid image dimensions.')
    const height=size/width
    const overlay=new Uint8ClampedArray(after.length)
    let changed=0,left=0,top=0,lighter=0,darker=0
    for(let i=0;i<after.length;i+=4){
        // Ignore small JPEG and text antialiasing variations.
        if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))<36)continue
        changed++
        const index=i/4
        if(index%width<Math.floor(width/2))left++
        if(index<width*Math.floor(height/2))top++
        // Compare perceived brightness separately from the RGB change threshold.
        const delta=(after[i]-before[i])*0.299+(after[i+1]-before[i+1])*0.587+(after[i+2]-before[i+2])*0.114
        if(delta>32)lighter++
        if(delta< -32)darker++
        overlay[i]=255
        overlay[i+1]=92
        overlay[i+2]=42
        overlay[i+3]=150
    }
    const percent=100*changed/size
    const amount=percent<0.1?'<0.1':percent.toFixed(1)
    const change=darker>=changed*0.8?'darkened':lighter>=changed*0.8?'brightened':'changed'
    const area=width>1 && height>1?location(left,top,changed):''
    const summary=changed?amount+'% of sampled pixels '+change+(area?', mostly'+area:'')+'.':'No visible changes above the comparison threshold.'
    return {overlay,percent,summary}
}
