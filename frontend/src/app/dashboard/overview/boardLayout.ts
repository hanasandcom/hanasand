export const widgets = ['machines','deployments','security','activity','work','usage'] as const
export type Widget = typeof widgets[number]
export type Layout = {order: Widget[], hidden: Widget[]}
export function readLayout(saved: string | null): Layout {
    let value
    try {value = JSON.parse(saved || '{}')} catch {value = {}}
    const valid = (keys: unknown): Widget[] => Array.isArray(keys) ? keys.filter(k=>widgets.includes(k)) : []
    return {order:[...new Set([...valid(value?.order),...widgets])],hidden:valid(value?.hidden)}
}

export function moveWidget(layout: Layout, source: Widget, target: Widget) {
    const order = [...layout.order]
    const index = order.indexOf(target)
    order.splice(order.indexOf(source),1)
    order.splice(index,0,source)
    return {...layout,order}
}
