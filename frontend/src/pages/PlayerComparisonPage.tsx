import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { comparePlayers, getPlayer } from '../api/players'
import { formatMetric, metricLabel, numericValue, roleLabel } from '../api/format'
import type { Player } from '../api/types'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { PlayerPicker } from '../components/PlayerPicker'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const comparisonMetrics = [
  'pass_completion_pct',
  'prog_passes_p90',
  'prog_carries_p90',
  'key_passes_p90',
  'shots_p90',
  'npxg_p90',
  'padj_pressures_p90',
  'padj_tackles_p90',
]
const palette = ['#77a99a', '#c5a96b', '#8aa5ba', '#c17d75', '#a990bc']

export function PlayerComparisonPage() {
  const [searchParams] = useSearchParams()
  const [selectedState, setSelectedState] = useState<Player[]>([])
  const [initialDismissed, setInitialDismissed] = useState(false)
  const [submittedIds, setSubmittedIds] = useState<number[]>([])
  const [initialPlayerId] = useState(() => Number(searchParams.get('player')) || 0)
  const initialPlayer = useApiResource(
    initialPlayerId ? `compare-seed:${initialPlayerId}` : null,
    () => getPlayer(initialPlayerId),
  )
  const selected = selectedState.length === 0 && !initialDismissed && initialPlayer.status === 'success'
    ? [initialPlayer.data]
    : selectedState

  const compareKey = submittedIds.length >= 2 ? `player-comparison:${submittedIds.join(',')}` : null
  const comparison = useApiResource(compareKey, () => comparePlayers(submittedIds))

  function addPlayer(player: Player) {
    if (selected.some((item) => item.player_id === player.player_id) || selected.length >= 10) return
    setSelectedState([...selected, player])
  }

  function removePlayer(playerId: number) {
    if (playerId === initialPlayerId) setInitialDismissed(true)
    setSelectedState(selected.filter((player) => player.player_id !== playerId))
  }

  function runComparison() {
    if (selected.length >= 2) {
      setSubmittedIds(selected.map((player) => player.player_id))
    }
  }

  const players = comparison.status === 'success' ? comparison.data.players : []
  const sameRole = players.length > 1 && players.every((player) => player.role === players[0].role)
  const radarData = comparisonMetrics.map((metric) => {
    const row: Record<string, string | number | null> = { metric: metricLabel(metric) }
    players.forEach((player) => {
      row[String(player.player_id)] = numericValue(player, `pct_${metric}`)
    })
    return row
  })

  return (
    <>
      <PageHeading
        title="Player comparison"
        description="Compare two or more players using their actual season metrics and role-specific percentiles."
      />
      <Panel
        title="Select players"
        description="Choose between two and ten players. Searches use the player-name endpoint."
      >
        <div className="compare-selectors">
          {selected.map((player, index) => (
            <div className="compare-selection" key={player.player_id}>
              <span className="selection-index">{String(index + 1).padStart(2, '0')}</span>
              <div className="selection-player">
                <strong>{player.nickname || player.player_name}</strong>
                <span>{player.team ?? 'Club unavailable'} · {roleLabel(player.role)}</span>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove ${player.player_name}`}
                onClick={() => removePlayer(player.player_id)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          ))}
          {selected.length < 10 && (
            <PlayerPicker
              value={null}
              label={selected.length === 0 ? 'Add a player' : 'Add another player'}
              excludeIds={selected.map((player) => player.player_id)}
              onSelect={addPlayer}
            />
          )}
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="button button-primary"
            disabled={selected.length < 2}
            onClick={runComparison}
          >
            <Plus size={16} aria-hidden="true" />
            Compare {selected.length >= 2 ? `${selected.length} players` : 'players'}
          </button>
          {selected.length > 0 && (
            <span className="field-hint">The API accepts up to 10 players per comparison.</span>
          )}
        </div>
      </Panel>

      {initialPlayer.status === 'loading' && <LoadingState label="Loading selected player" />}
      {initialPlayer.status === 'error' && <ErrorState message={initialPlayer.error} />}
      {comparison.status === 'loading' && <LoadingState label="Comparing season records" />}
      {comparison.status === 'error' && <ErrorState message={comparison.error} />}
      {comparison.status === 'success' && players.length > 0 && (
        <>
          <div className="content-grid comparison-grid">
            {sameRole && (
              <Panel
                title="Within-role percentiles"
                description={`${roleLabel(players[0].role)} cohort · each percentile is relative to that role in this dataset`}
              >
                <div className="chart-wrap chart-wrap-radar">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} outerRadius="72%">
                      <PolarGrid stroke="#34413f" />
                      <PolarAngleAxis dataKey="metric" stroke="#b6c1bd" tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          background: '#111719',
                          border: '1px solid #40504d',
                          color: '#eef1ef',
                        }}
                        formatter={(value) => [`${Math.round(Number(value) * 100)}th percentile`, '']}
                      />
                      {players.map((player, index) => (
                        <Radar
                          key={player.player_id}
                          name={player.nickname || player.player_name}
                          dataKey={String(player.player_id)}
                          stroke={palette[index % palette.length]}
                          fill={palette[index % palette.length]}
                          fillOpacity={0.08}
                          strokeWidth={2}
                          connectNulls={false}
                        />
                      ))}
                      <Legend />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <p className="chart-caption">
                  Percentiles show relative position for each metric; they do not encode whether a higher value is desirable.
                </p>
              </Panel>
            )}
            <Panel
              title="Season metrics"
              description="Raw rates and within-role percentiles remain paired for interpretation"
              className={!sameRole ? 'full-width' : ''}
            >
              {!sameRole && (
                <p className="panel-disclaimer">
                  These players have different roles. Percentiles use separate role cohorts, so only raw metric values are compared.
                </p>
              )}
              <div className="comparison-table-scroll">
                <table className="data-table comparison-table">
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      {players.map((player) => (
                        <th scope="col" key={player.player_id}>
                          <Link to={`/players/${player.player_id}`} className="table-link">
                            {player.nickname || player.player_name}
                          </Link>
                          <small>{player.team ?? 'Club unavailable'}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonMetrics.map((metric) => (
                      <tr key={metric}>
                        <th scope="row">{metricLabel(metric)}</th>
                        {players.map((player) => {
                          const raw = numericValue(player, metric)
                          const percentile = numericValue(player, `pct_${metric}`)
                          return (
                            <td key={player.player_id}>
                              <strong>{formatMetric(raw, metric)}</strong>
                              {sameRole && (
                                <small>
                                  {percentile === null ? 'No percentile' : `${Math.round(percentile * 100)}th percentile`}
                                </small>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
          <p className="page-footnote">
            Metric direction varies: more is not universally better. No automatic winner is assigned.
          </p>
        </>
      )}
      {comparison.status === 'idle' && (
        <EmptyState
          title="Choose players to compare"
          description="Select at least two players, then compare their 2015/16 season records."
        />
      )}
    </>
  )
}
