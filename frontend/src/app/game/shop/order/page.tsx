import OrderStatus from './status'

export const metadata = { title: 'Purchase status | Hanasand' }

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
    const { order } = await searchParams
    return <OrderStatus orderId={typeof order === 'string' ? order : ''} />
}
