import { formatMetric, metricLabel, numericValue } from '../api/format'
import type { ApiValue } from '../api/types'

export function MetricBars({
  record,
  metrics,
  mode = 'raw',
}: {
  record: Record<string, ApiValue>
  metrics: string[]
  mode?: 'raw' | 'percentile'
}) {
  return (
    <div className="metric-bars">
      {metrics.map((metric) => {
        const key = mode === 'percentile' ? `pct_${metric}` : metric
        const value = numericValue(record, key)
        const visible = value === null ? 0 : Math.max(0, Math.min(1, value))
        return (
          <div className="metric-bar-row" key={key}>
            <span className="metric-bar-label">{metricLabel(metric)}</span>
            <div className="metric-track" aria-hidden="true">
              <span
                style={{
                  width: `${visible * 100}%`,
                  backgroundColor:
                    value === null
                      ? undefined
                      : visible < 0.4
                        ? '#8b3921'
                        : visible < 0.7
                          ? '#d9820a'
                          : '#458431',
                }}
              />
            </div>
            <span className="metric-bar-value">
              {value === null ? '—' : mode === 'percentile'
                ? formatMetric(value, key)
                : formatMetric(value, metric)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
