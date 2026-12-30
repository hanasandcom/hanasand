import { createRoot } from 'react-dom/client'
import ServiceOperations from '../../src/app/dashboard/activity/serviceOperations'
import { homeChat } from '../../src/components/header/homeChat'

homeChat.addEventListener('open', event => {
    document.querySelector('output')!.textContent = (event as CustomEvent<string>).detail
})
createRoot(document.getElementById('root')!).render(<ServiceOperations targets={[{
    id: 'run-1', vmName: 'web-01', serviceName: 'api', repo: 'team/api', updatedAt: '2026-11-01T12:00:00Z',
    endpoint: 'https://api.example.org/health', status: 'running',
}]} />)
