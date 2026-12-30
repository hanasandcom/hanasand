import { createRoot } from 'react-dom/client'
import { Checklist } from '../../src/app/dashboard/activation/progress'
import { Panel } from '../../src/app/dashboard/integrations/destinations'
import ReportConnections from '../../src/app/dashboard/integrations/reportConnections'

const workspace = { id: 'fictional', name: 'Example' }
createRoot(document.getElementById('root')!).render(<>
    <Checklist {...workspace} />
    <Panel {...workspace} editable />
    <ReportConnections {...workspace} />
</>)
