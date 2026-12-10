import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatMetric, numericValue } from '../api/format'
import { compareTeams, getTeam, getTeamMatches, getTeams, getTeamStyles } from '../api/teams'
import type { Team, TeamMatch, TeamStyle } from '../api/types'
import { Pagination } from '../components/Pagination'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { SeasonMatchTable } from '../components/SeasonMatchTable'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const pageSize = 10
const teamComparisonMetrics = [
  'possession_share_mean',
  'pass_completion_mean',
  'ppda_mean',
  'field_tilt_mean',
  'shots_per_100_passes_mean',
  'prog_actions_per_100_passes_mean',
]

interface TeamProfileData {
  team: Team
  matches: { items: TeamMatch[]; total: number; limit: number; offset: number }
}

export function TeamProfilePage() {
  const { teamId: teamIdText } = useParams()
  const teamId = Number(teamIdText)
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)
  const [compareId, setCompareId] = useState('')
  const [submittedCompareId, setSubmittedCompareId] = useState('')
  const validId = Number.isInteger(teamId) && teamId > 0
  const resource = useApiResource<TeamProfileData>(
    validId ? `team-profile:${teamId}:${offset}:${retry}` : null,
    async () => {
      const [team, matches] = await Promise.all([
        getTeam(teamId),
        getTeamMatches(teamId, pageSize, offset),
      ])
      return { team, matches }
    },
  )
  const teamOptions = useApiResource('team-profile-options', () => getTeams({ limit: 100 }))
  const styleResource = useApiResource<{ items: TeamStyle[] }>(
    'team-profile-style-map',
    getTeamStyles,
  )
  const comparisonKey = submittedCompareId
    ? `team-comparison:${teamId}:${submittedCompareId}`
    : null
  const comparison = useApiResource(comparisonKey, () =>
    compareTeams([teamId, Number(submittedCompareId)]),
  )

  if (!validId) {
    return <EmptyState title="Team not found" description="Choose a club from the team explorer." />
  }
  if (resource.status === 'loading' || resource.status === 'idle') {
    return <LoadingState label="Loading team profile" />
  }
  if (resource.status === 'error') {
    return <ErrorState message={resource.error} onRetry={() => setRetry((value) => value + 1)} />
  }

  const { team, matches } = resource.data
  const compareTeamsList = comparison.status === 'success' ? comparison.data.teams : []
  const stylePoints = styleResource.status === 'success'
    ? styleResource.data.items.filter((style) => style.pc1 !== null && style.pc2 !== null)
    : []
  const clusterColors = ['#77a99a', '#c5a96b', '#8aa5ba', '#c17d75', '#a990bc']

  return (
    <>
      <div className="breadcrumb"><Link to="/teams">Teams</Link><span>/</span><span>{team.team}</span></div>
      <PageHeading
        title={team.team}
        description="Season overview and match record · Premier League 2015/16"
        actions={<Link className="button button-secondary" to="/workspace?tab=report">Scouting report</Link>}
      />
      <div className="team-style-banner">
        <div>
          <span className="context-label">SEASON STYLE</span>
          <strong>{team.cluster_label ?? 'No style classification returned'}</strong>
        </div>
        {team.nearest_teams && (
          <div className="nearest-teams">
            <span className="context-label">NEAREST STYLE PEERS</span>
            <span>{team.nearest_teams}</span>
          </div>
        )}
      </div>
      <section className="stats-strip profile-stats" aria-label="Team season summary">
        <div className="stat-item"><strong>{formatMetric(team.matches, 'matches')}</strong><span>Matches</span></div>
        <div className="stat-item"><strong>{formatMetric(team.possession_share_mean, 'possession_share_mean')}</strong><span>Average possession</span></div>
        <div className="stat-item"><strong>{formatMetric(team.pass_completion_mean, 'pass_completion_mean')}</strong><span>Pass completion</span></div>
        <div className="stat-item"><strong>{formatMetric(team.ppda_mean, 'ppda_mean')}</strong><span>PPDA</span></div>
      </section>
      <Panel
        title="Team style position"
        description="PCA coordinates from the existing style model; position reflects 28 season-style features"
        className="team-style-map-panel"
      >
        {styleResource.status === 'loading' && <LoadingState label="Loading team style coordinates" />}
        {styleResource.status === 'error' && <ErrorState message={styleResource.error} />}
        {styleResource.status === 'success' && stylePoints.length > 0 ? (
          <>
            <div className="chart-wrap team-style-map">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 18, bottom: 10, left: 0 }}>
                  <CartesianGrid stroke="#293638" />
                  <XAxis
                    type="number"
                    dataKey="pc1"
                    name="PC1"
                    tickLine={false}
                    axisLine={false}
                    stroke="#94a29d"
                  />
                  <YAxis
                    type="number"
                    dataKey="pc2"
                    name="PC2"
                    tickLine={false}
                    axisLine={false}
                    stroke="#94a29d"
                  />
                  <Tooltip
                    cursor={{ stroke: '#40504d', strokeDasharray: '3 3' }}
                    contentStyle={{
                      background: '#111719',
                      border: '1px solid #40504d',
                      borderRadius: 6,
                      color: '#eef1ef',
                    }}
                    formatter={(value, name) => [Number(value).toFixed(2), String(name)]}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.team ? String(payload[0].payload.team) : ''
                    }
                  />
                  {Array.from(new Set(stylePoints.map((style) => style.cluster ?? -1))).map((cluster) => (
                    <Scatter
                      key={cluster}
                      name={`Cluster ${cluster}`}
                      data={stylePoints
                        .filter((style) => (style.cluster ?? -1) === cluster)
                        .map((style) => ({
                          team: style.team,
                          pc1: style.pc1,
                          pc2: style.pc2,
                          selected: style.team_id === team.team_id,
                        }))}
                      fill={clusterColors[cluster >= 0 ? cluster % clusterColors.length : 0]}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-caption">
              PC1 and PC2 are the stored PCA coordinates, not new rankings. Clusters describe season playing styles.
            </p>
          </>
        ) : styleResource.status === 'success' ? (
          <EmptyState
            title="PCA coordinates unavailable"
            description="The team-style endpoint returned no usable PC1 or PC2 values."
          />
        ) : null}
      </Panel>
      <div className="content-grid profile-grid">
        <Panel title="Season metrics" description="Selected team aggregates returned by the team profile endpoint">
          <div className="team-metric-head"><span>Metric</span><span>Value</span><span>League percentile</span><span /></div>
          <div className="team-metric-list">
            {[
              ['possession_share_mean', 'pct_possession_share'],
              ['pass_completion_mean', 'pct_pass_completion'],
              ['prog_actions_per_100_passes_mean', 'pct_prog_actions_per_100_passes'],
              ['final_third_entries_per_100_passes_mean', 'pct_final_third_entries_per_100_passes'],
              ['field_tilt_mean', 'pct_field_tilt'],
              ['high_regain_share_mean', 'pct_high_regain_share'],
              ['shots_per_100_passes_mean', 'pct_shots_per_100_passes'],
              ['own_half_loss_share_mean', 'pct_own_half_loss_share'],
            ].map(([metric, percentile]) => (
              <div className="team-metric-row" key={metric}>
                <span>{metric.replaceAll('_mean', '').replaceAll('_', ' ')}</span>
                <strong>{formatMetric(numericValue(team, metric), metric)}</strong>
                <span className="metric-track" aria-hidden="true">
                  <span
                    style={{
                      width: `${Math.min(100, Math.max(0, (numericValue(team, percentile) ?? 0) * 100))}%`,
                    }}
                  />
                </span>
                <span className="percentile-cell">
                  {formatMetric(numericValue(team, percentile), percentile)}
                </span>
              </div>
            ))}
          </div>
          <p className="chart-caption">Percentiles compare this club with teams in the same league season.</p>
        </Panel>
        <Panel title="Compare teams" description="Compare this club with another team in the available season metrics">
          <label className="field-label">
            Compare with
            <select value={compareId} onChange={(event) => setCompareId(event.target.value)}>
              <option value="">Choose a club</option>
              {teamOptions.status === 'success' && teamOptions.data.items
                .filter((option) => option.team_id !== teamId)
                .map((option) => (
                  <option key={option.team_id} value={option.team_id}>{option.team}</option>
                ))}
            </select>
          </label>
          <button
            type="button"
            className="button button-primary compare-team-button"
            disabled={!compareId}
            onClick={() => setSubmittedCompareId(compareId)}
          >
            Compare season metrics
          </button>
          {teamOptions.status === 'error' && <p className="field-hint field-error">{teamOptions.error}</p>}
          {comparison.status === 'loading' && <LoadingState label="Loading team comparison" />}
          {comparison.status === 'error' && <ErrorState message={comparison.error} />}
          {compareTeamsList.length === 2 && (
            <TeamComparisonTable teams={compareTeamsList} />
          )}
          {comparison.status === 'idle' && (
            <p className="field-hint">Choose another club to load its actual season values.</p>
          )}
        </Panel>
      </div>
      <Panel
        title="Match history"
        description={`${matches.total} team-match records · most recent first`}
        className="match-history-panel"
      >
        {matches.items.length === 0 ? (
          <EmptyState title="No match history" description="No team-match records were returned." />
        ) : (
          <>
            <SeasonMatchTable items={matches.items} type="team" />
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
      <p className="page-footnote">
        Team-style labels are descriptive. Match history includes team-level aggregates, scores, and dates.
      </p>
    </>
  )
}

function TeamComparisonTable({ teams }: { teams: Team[] }) {
  return (
    <div className="table-scroll team-comparison-scroll">
      <table className="data-table team-comparison-table">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            {teams.map((team) => <th scope="col" key={team.team_id}>{team.team}</th>)}
          </tr>
        </thead>
        <tbody>
          {teamComparisonMetrics.map((metric) => (
            <tr key={metric}>
              <th scope="row">{metric.replaceAll('_mean', '').replaceAll('_', ' ')}</th>
              {teams.map((team) => (
                <td key={team.team_id}>{formatMetric(numericValue(team, metric), metric)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
