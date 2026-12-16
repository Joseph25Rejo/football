import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getOverview } from '../api/overview'
import { styleClusterClass } from '../api/format'
import { getTeams, getTeamStyles } from '../api/teams'
import type { OverviewStats, Team, TeamStyle } from '../api/types'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { useApiResource } from '../hooks/useApiResource'

interface OverviewData {
  stats: OverviewStats
  styles: TeamStyle[]
  teams: Team[]
}

export function OverviewPage() {
  const [retry, setRetry] = useState(0)
  const resource = useApiResource<OverviewData>(`overview-${retry}`, async () => {
    const [stats, styles, teams] = await Promise.all([
      getOverview(),
      getTeamStyles(),
      getTeams({ limit: 5, sort_by: 'team', sort_order: 'asc' }),
    ])
    return { stats, styles: styles.items, teams: teams.items }
  })

  if (resource.status === 'loading' || resource.status === 'idle') {
    return <LoadingState label="Loading the historical dataset" />
  }
  if (resource.status === 'error') {
    return <ErrorState message={resource.error} onRetry={() => setRetry((value) => value + 1)} />
  }

  const { stats, styles, teams } = resource.data
  const distribution = styles.reduce<{ label: string; count: number }[]>((items, style) => {
    if (!style.cluster_label) return items
    const existing = items.find((item) => item.label === style.cluster_label)
    if (existing) existing.count += 1
    else items.push({ label: style.cluster_label, count: 1 })
    return items
  }, [])
  const styleByTeam = new Map(styles.map((style) => [style.team_id, style.cluster_label]))

  return (
    <>
      <PageHeading
        title="Overview"
        description="Explore player evidence, team styles, and match records from a completed season."
      />
      <p className="source-line">
        <span className="status-dot" aria-hidden="true" />
        StatsBomb Open Data <span>·</span> Premier League <span>·</span> 2015/16
      </p>
      <section className="stats-strip" aria-label="Dataset coverage">
        <div className="stat-item">
          <strong>{stats.matches.toLocaleString()}</strong>
          <span>Matches</span>
        </div>
        <div className="stat-item">
          <strong>{stats.qualified_players.toLocaleString()}</strong>
          <span>Qualified players</span>
        </div>
        <div className="stat-item">
          <strong>{stats.teams.toLocaleString()}</strong>
          <span>Teams</span>
        </div>
        <div className="stat-item">
          <strong>{stats.events.toLocaleString()}</strong>
          <span>Recorded events</span>
        </div>
      </section>
      <div className="content-grid overview-grid">
        <Panel
          title="Team style distribution"
          description="Teams in each descriptive season-style cluster"
          actions={<span className="panel-meta">{styles.length} teams</span>}
        >
          {distribution.length === 0 ? (
            <EmptyState
              title="Style classifications unavailable"
              description="No team-style labels were returned by the API."
            />
          ) : (
            <>
              <div className="chart-wrap chart-wrap-tall">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distribution}
                    layout="vertical"
                    margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
                    barCategoryGap={24}
                  >
                    <CartesianGrid horizontal={false} stroke="#d7dfe8" />
                    <XAxis
                      type="number"
                      domain={[0, 'dataMax']}
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      stroke="#42566b"
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={194}
                      tickLine={false}
                      axisLine={false}
                      stroke="#17222e"
                    />
                    <Tooltip
                      cursor={{ fill: '#ffffff' }}
                      contentStyle={{
                        background: '#e9edf2',
                        border: '1px solid #b3c1d0',
                        borderRadius: 4,
                        color: '#17222e',
                      }}
                      formatter={(value) => [`${value} teams`, 'Count']}
                    />
                    <Bar
                      dataKey="count"
                      name="Teams"
                      fill="#e89b26"
                      radius={[0, 3, 3, 0]}
                      maxBarSize={22}
                    >
                      {distribution.map((item, index) => (
                        <Cell
                          key={item.label}
                          fill={[
                            '#d9820a',
                            '#42566b',
                            '#8b3921',
                            '#458431',
                            '#5d329f',
                            '#b68720',
                          ][index % 6]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="chart-caption">
                Cluster labels describe season-style patterns; they are not quality rankings.
              </p>
            </>
          )}
        </Panel>
        <Panel
          title="Team index"
          description="A sample of clubs and their existing style labels"
          actions={<Link className="text-link" to="/teams">All teams</Link>}
        >
          {teams.length === 0 ? (
            <EmptyState title="No teams found" description="The team endpoint returned no records." />
          ) : (
            <div className="table-scroll">
              <table className="data-table team-index-table">
                <thead>
                  <tr>
                    <th scope="col">Club</th>
                    <th scope="col">Style classification</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.team_id}>
                      <td>
                        <Link className="table-link" to={`/teams/${team.team_id}`}>
                          {team.team}
                        </Link>
                      </td>
                      <td>
                        <span
                          className={`style-label ${styleClusterClass(styleByTeam.get(team.team_id))}`}
                        >
                          {styleByTeam.get(team.team_id) ?? 'Not classified'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
      <p className="page-footnote">
        The API exposes historical season aggregates and match records, not live coverage or raw
        event-level exploration.
      </p>
    </>
  )
}
