import ServiceDomains from '../deployments/ServiceDomains'
import type { AppTarget } from './composePlan'

export default function ComposePublication({app, port, version}: {app: AppTarget, port: number, version: string}) {
    if (!app.id || !version || !Number.isInteger(port) || port === app.guestPort) return null
    return <ServiceDomains key={version} name={app.vmName} deployment={{
        id: app.id, serviceName: app.serviceName, status:'running', guestPort:port, stackVersion:version,
    }}/>
}
