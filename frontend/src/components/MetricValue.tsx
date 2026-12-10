import { formatMetric, metricLabel } from '../api/format'

export function MetricValue({
  label,
  value,
  metricKey,
  detail,
}: {
  label?: string
  value: number | null
  metricKey: string
  detail?: string
}) {
  return (
    <div className="metric-value">
      <span className="metric-label">{label ?? metricLabel(metricKey)}</span>
      <strong>{formatMetric(value, metricKey)}</strong>
      {detail && <span className="metric-detail">{detail}</span>}
    </div>
  )
}
