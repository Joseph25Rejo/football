import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatMetric, styleClusterClass } from '../api/format'
import { getTeams, getTeamStyles, type TeamListParams } from '../api/teams'
import type { TeamStyle } from '../api/types'
import { Pagination } from '../components/Pagination'
import { PageHeading } from '../components/PageHeading'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const pageSize = 20

export function TeamsPage() {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sortBy, setSortBy] = useState<NonNullable<TeamListParams['sort_by']>>('team')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const params: TeamListParams = {
    limit: pageSize,
    offset,
    search: debouncedSearch || undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
  }
  const teams = useApiResource(JSON.stringify({ ...params, retry }), () => getTeams(params))
  const styles = useApiResource<{ items: TeamStyle[] }>('team-style-index', getTeamStyles)
  const styleByTeam = new Map(
    styles.status === 'success'
      ? styles.data.items.map((style) => [style.team_id, style.cluster_label])
      : [],
  )

  return (
    <>
      <PageHeading
        title="Teams"
        description="Explore season-level club profiles, style classifications, and match history."
        actions={<span className="record-count">{teams.status === 'success' ? `${teams.data.total} clubs` : '2015/16'}</span>}
      />
      <section className="filter-bar team-filters" aria-label="Team filters">
        <label className="field-label search-field">
          Search clubs
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setOffset(0)
            }}
            placeholder="Club name"
          />
        </label>
        <label className="field-label">
          Sort by
          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(event) => {
              const [nextSort, nextOrder] = event.target.value.split(':') as [
                NonNullable<TeamListParams['sort_by']>,
                'asc' | 'desc',
              ]
              setSortBy(nextSort)
              setSortOrder(nextOrder)
              setOffset(0)
            }}
          >
            <option value="team:asc">Name A–Z</option>
            <option value="team:desc">Name Z–A</option>
            <option value="matches:desc">Matches · high to low</option>
            <option value="possession_share_mean:desc">Possession share · high to low</option>
            <option value="pass_completion_mean:desc">Pass completion · high to low</option>
            <option value="ppda_mean:asc">PPDA · low to high</option>
          </select>
        </label>
      </section>
      {styles.status === 'error' && (
        <p className="field-hint field-error">Style classifications could not be loaded: {styles.error}</p>
      )}
      {teams.status === 'loading' || teams.status === 'idle' ? (
        <LoadingState label="Loading team records" />
      ) : teams.status === 'error' ? (
        <ErrorState message={teams.error} onRetry={() => setRetry((value) => value + 1)} />
      ) : teams.data.items.length === 0 ? (
        <EmptyState
          title="No clubs match this search"
          description="Try a different club name or clear the search."
        />
      ) : (
        <>
          <div className="table-scroll table-panel">
            <table className="data-table team-table">
              <thead>
                <tr>
                  <th scope="col">Club</th>
                  <th scope="col">Style classification</th>
                  <th scope="col">Matches</th>
                  <th scope="col">Possession</th>
                  <th scope="col">Pass completion</th>
                  <th scope="col">PPDA</th>
                </tr>
              </thead>
              <tbody>
                {teams.data.items.map((team) => (
                  <tr key={team.team_id}>
                    <td><Link className="player-name-link" to={`/teams/${team.team_id}`}><strong>{team.team}</strong></Link></td>
                    <td><span className={`style-label ${styleClusterClass(styleByTeam.get(team.team_id))}`}>{styleByTeam.get(team.team_id) ?? 'Not classified'}</span></td>
                    <td className="numeric-cell">{formatMetric(team.matches, 'matches')}</td>
                    <td className="numeric-cell">{formatMetric(team.possession_share_mean, 'possession_share_mean')}</td>
                    <td className="numeric-cell">{formatMetric(team.pass_completion_mean, 'pass_completion_mean')}</td>
                    <td className="numeric-cell">{formatMetric(team.ppda_mean, 'ppda_mean')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            total={teams.data.total}
            limit={teams.data.limit}
            offset={teams.data.offset}
            onPageChange={setOffset}
          />
        </>
      )}
      <p className="page-footnote">
        Style labels are descriptive model groupings. Team statistics are season averages or rate measures as named.
      </p>
    </>
  )
}
