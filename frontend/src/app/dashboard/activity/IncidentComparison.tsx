import { incidentComparison } from './incidentSignals'
import { stamp } from './serviceData'

type Reading = Parameters<typeof incidentComparison>[0]

export default function IncidentComparison({ first, next }: { first: Reading, next: Reading }) {
    const rows = incidentComparison(first, next)
    if (!rows.length) return null
    return <div className='overflow-x-auto'>
        <table className='w-full text-right tabular-nums'>
            <caption className='py-2 text-left text-ui-muted'>
                Rolling {next.hours}h windows may overlap. A dash means no reading.
            </caption>
            <thead><tr>
                <th scope='col' className='text-left'>Signal</th>
                <th scope='col'>{stamp(first.capturedAt)}</th>
                <th scope='col'>{stamp(next.capturedAt)}</th>
            </tr></thead>
            <tbody>{rows.map(row => <tr key={row.label} className='border-t border-ui-border'>
                <th scope='row' className='py-2 text-left font-normal'>{row.label}</th>
                <td className='text-ui-muted'>{row.before}</td>
                <td>{row.after}</td>
            </tr>)}</tbody>
        </table>
    </div>
}
