import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatMetric, roleLabel } from '../api/format'
import { getPlayer, getPlayerMatches } from '../api/players'
import type { Player, PlayerMatch } from '../api/types'
import { MetricBars } from '../components/MetricBars'
import { Pagination } from '../components/Pagination'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { SeasonMatchTable } from '../components/SeasonMatchTable'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const pageSize = 10
const profileMetricGroups = [
  { label: 'Progression', keys: ['pass_attempts_p90', 'pass_completion_pct', 'prog_passes_p90', 'prog_carries_p90'] },
  { label: 'Chance creation', keys: ['key_passes_p90', 'xg_assisted_p90', 'final_third_entries_p90', 'box_entries_p90'] },
  { label: 'Scoring', keys: ['shots_p90', 'npxg_p90', 'box_shot_share', 'npxg_per_shot'] },
  { label: 'Defensive work', keys: ['padj_pressures_p90', 'padj_tackles_p90', 'padj_interceptions_p90', 'recoveries_p90'] },
]

interface PlayerProfileData {
  player: Player
  matches: { items: PlayerMatch[]; total: number; limit: number; offset: number }
}

export function PlayerProfilePage() {
  const { playerId: playerIdText } = useParams()
  const playerId = Number(playerIdText)
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)
  const validId = Number.isInteger(playerId) && playerId > 0
  const resource = useApiResource<PlayerProfileData>(
    validId ? `player-profile:${playerId}:${offset}:${retry}` : null,
    async () => {
      const [player, matches] = await Promise.all([
        getPlayer(playerId),
        getPlayerMatches(playerId, pageSize, offset),
      ])
      return { player, matches }
    },
  )

  if (!validId) {
    return <EmptyState title="Player not found" description="Choose a player from the player explorer." />
  }
  if (resource.status === 'loading' || resource.status === 'idle') {
    return <LoadingState label="Loading player profile" />
  }
  if (resource.status === 'error') {
    return <ErrorState message={resource.error} onRetry={() => setRetry((value) => value + 1)} />
  }

  const { player, matches } = resource.data
  return (
    <>
      <div className="breadcrumb"><Link to="/players">Players</Link><span>/</span><span>{player.nickname || player.player_name}</span></div>
      <PageHeading
        title={player.nickname || player.player_name}
        description={`${player.team ?? 'Club unavailable'} · ${roleLabel(player.role)}${player.primary_position ? ` · ${player.primary_position}` : ''}`}
        actions={<Link className="button button-secondary" to={`/compare?player=${player.player_id}`}>Compare player</Link>}
      />
      {player.nickname && <p className="profile-legal-name">{player.player_name}</p>}
      {player.low_minutes && (
        <p className="notice-banner">
          This player is below the API’s low-minutes warning threshold. Rate-based metrics may have limited season coverage.
        </p>
      )}
      <div className="stats-strip profile-stats" aria-label="Player season summary">
        <div className="stat-item"><strong>{formatMetric(player.minutes, 'minutes')}</strong><span>Minutes</span></div>
        <div className="stat-item"><strong>{formatMetric(player.matches_played, 'matches_played')}</strong><span>Matches played</span></div>
        <div className="stat-item"><strong>{formatMetric(numberField(player, 'shots_p90'), 'shots_p90')}</strong><span>Shots / 90</span></div>
        <div className="stat-item"><strong>{formatMetric(numberField(player, 'npxg_p90'), 'npxg_p90')}</strong><span>Non-penalty xG / 90</span></div>
      </div>
      <div className="content-grid profile-grid">
        <Panel
          title="Season metrics"
          description="Within-role percentiles for this player in the 2015/16 league dataset"
        >
          <p className="panel-disclaimer">
            Percentile ranks are metric-specific and do not represent a single quality score.
          </p>
          <div className="metric-groups">
            {profileMetricGroups.map((group) => (
              <section key={group.label} className="metric-group">
                <h3>{group.label}</h3>
                <MetricBars record={player} metrics={group.keys} mode="percentile" />
              </section>
            ))}
          </div>
        </Panel>
        <Panel
          title="Match record"
          description={`${matches.total} player-match records in the season dataset`}
          actions={matches.total > pageSize ? <span className="panel-meta">Most recent first</span> : undefined}
        >
          {matches.items.length === 0 ? (
            <EmptyState title="No match records" description="No match-level player data was returned." />
          ) : (
            <>
              <SeasonMatchTable items={matches.items} type="player" />
              {matches.total > pageSize && (
                <Pagination
                  total={matches.total}
                  limit={matches.limit}
                  offset={matches.offset}
                  onPageChange={setOffset}
                />
              )}
            </>
          )}
        </Panel>
      </div>
      {matches.items.length > 1 && (
        <Panel
          title="Recent match output"
          description="Available match-level shots and non-penalty xG for the current page of results"
          className="player-match-trend"
        >
          <div className="chart-wrap player-match-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={[...matches.items].reverse().map((match) => ({
                  week: match.match_week ?? match.match_id,
                  shots: match.shots,
                  npxg: match.npxg,
                  opponent: match.opponent,
                }))}
                margin={{ top: 10, right: 12, bottom: 4, left: -12 }}
              >
                <CartesianGrid stroke="#293638" strokeDasharray="3 3" />
                <XAxis
                  dataKey="week"
                  tickLine={false}
                  axisLine={false}
                  stroke="#94a29d"
                  tickFormatter={(week) => `MW ${week}`}
                />
                <YAxis tickLine={false} axisLine={false} stroke="#94a29d" />
                <Tooltip
                  contentStyle={{
                    background: '#111719',
                    border: '1px solid #40504d',
                    borderRadius: 6,
                    color: '#eef1ef',
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.opponent
                      ? `vs ${payload[0].payload.opponent}`
                      : ''
                  }
                />
                <Line
                  type="monotone"
                  dataKey="shots"
                  name="Shots"
                  stroke="#77a99a"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#77a99a' }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="npxg"
                  name="Non-penalty xG"
                  stroke="#c5a96b"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#c5a96b' }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-caption">
            The current match page is ordered backward in time; this chart is descriptive and not a rolling season model.
          </p>
        </Panel>
      )}
      <p className="page-footnote">
        Season metrics come from the player-season endpoint; match rows show the available player-match aggregates.
        <span> A dash means the API returned no value for that metric.</span>
      </p>
    </>
  )
}

function numberField(player: Player, key: string): number | null {
  const value = player[key]
  return typeof value === 'number' ? value : null
}

