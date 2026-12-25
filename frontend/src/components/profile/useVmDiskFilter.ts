import { useCallback, useEffect, useRef, useState } from 'react'
import getLatestVMMetrics from '@/utils/vms/fetch/metrics/getLatestVMMetrics'

export default function useVmDiskFilter(organizationId: string) {
    const [diskState, setDiskState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
    const [diskTotalsMb, setDiskTotalsMb] = useState<Map<string, number | null>>(new Map())
    const diskMetricsLoaded = useRef(false)
    const diskMetricsLoading = useRef(false)
    const diskMetricsGeneration = useRef(0)
    const loadDiskMetrics = useCallback(async () => {
        if (diskMetricsLoaded.current || diskMetricsLoading.current) return
        const generation = diskMetricsGeneration.current
        diskMetricsLoading.current = true
        setDiskState('loading')
        try {
            const metrics = await getLatestVMMetrics()
            if (generation !== diskMetricsGeneration.current) return
            const totals = new Map<string, number | null>()
            const timestamps = new Map<string, number>()
            for (const metric of metrics) {
                const name = metric.name.toLocaleLowerCase()
                const timestamp = Date.parse(metric.created_at)
                if (!Number.isFinite(timestamp) || timestamp < (timestamps.get(name) ?? -Infinity)) continue
                timestamps.set(name, timestamp)
                const diskTotalMb = metric.disk_total_mb == null ? null : Number(metric.disk_total_mb)
                totals.set(name, diskTotalMb !== null && Number.isFinite(diskTotalMb) ? diskTotalMb : null)
            }
            setDiskTotalsMb(totals)
            diskMetricsLoaded.current = true
            setDiskState('ready')
        } catch {
            if (generation === diskMetricsGeneration.current) setDiskState('error')
        } finally {
            if (generation === diskMetricsGeneration.current) diskMetricsLoading.current = false
        }
    }, [organizationId])
    useEffect(() => {
        diskMetricsGeneration.current++
        diskMetricsLoaded.current = false
        diskMetricsLoading.current = false
        setDiskTotalsMb(new Map())
        setDiskState('idle')
    }, [organizationId])
    return { diskState, diskTotalsMb, loadDiskMetrics }
}
