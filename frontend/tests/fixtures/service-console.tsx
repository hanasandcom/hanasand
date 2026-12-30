import { createRoot } from 'react-dom/client'
import ControlCenter from '../../src/app/dashboard/automation/controlCenter'
import ServiceOperations from '../../src/app/dashboard/activity/serviceOperations'

createRoot(document.getElementById('root')!).render(<>
    <ControlCenter />
    <ServiceOperations selected='run-1' targets={[{
        id: 'run-1', vmName: 'web-01', serviceName: 'api', repo: 'team/api', updatedAt: new Date().toISOString(),
        endpoint: 'https://api.example.org/health', status: 'running',
    }]} />
</>)
