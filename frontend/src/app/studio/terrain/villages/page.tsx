import { redirect } from 'next/navigation'

export const metadata = { title: 'Villages | Studio | Hanasand' }

export default function VillagesPage() {
    redirect('/studio/villages/buildings')
}
