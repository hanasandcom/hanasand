import { ChartNoAxesCombined, History, LayoutDashboard, Rocket } from 'lucide-react'

export const quickActions = [
    {href:'/dashboard', title:'Dashboard', label:'Dashboard', icon:LayoutDashboard, digit:'1'},
    {href:'/timeline', title:'Resume work across devices', label:'Resume', icon:History, digit:'2'},
    {href:'/deployments', title:'Open deployments', label:'Deploy', icon:Rocket, digit:'3'},
    {href:'/subscription?view=analytics', title:'View usage analytics', label:'Usage', icon:ChartNoAxesCombined, digit:'4'},
]

export function shortcutTarget(event: KeyboardEvent) {
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing || event.defaultPrevented) return
    if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable],[role="textbox"],[role="dialog"],[role="application"]')) return
    return quickActions.find(item=>'Digit'+item.digit===event.code)?.href
}
