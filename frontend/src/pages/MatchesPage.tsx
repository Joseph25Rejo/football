import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../api/format'
import { getMatches, type MatchListParams } from '../api/matches'
import { getTeams } from '../api/teams'
import { PageHeading } from '../components/PageHeading'
import { Pagination } from '../components/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const pageSize = 20

export function MatchesPage() {
  const [teamId, setTeamId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)
  const params: MatchListParams = {
    limit: pageSize,
    offset,
    team_id: teamId ? Number(teamId) : undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    sort_order: sortOrder,
  }
  const matches = useApiResource(JSON.stringify({ ...params, retry }), () => getMatches(params))
  const teams = useApiResource('match-team-options', () => getTeams({ limit: 100 }))

  function updateFilter(update: () => void) {
    update()
    setOffset(0)
  }

  return (
    <>
      <PageHeading
        title="Matches"
        description="Review match records, scores, and the lineup information exposed by the historical dataset."
        actions={<span className="record-count">{matches.status === 'success' ? `${matches.data.total} matches` : '2015/16'}</span>}
      />
      <section className="filter-bar match-filters" aria-label="Match filters">
        <label className="field-label">
          Club
          <select
            value={teamId}
            onChange={(event) => updateFilter(() => setTeamId(event.target.value))}
          >
            <option value="">All clubs</option>
            {teams.status === 'success' && teams.data.items.map((team) => (
              <option value={team.team_id} key={team.team_id}>{team.team}</option>
            ))}
          </select>
        </label>
        <label className="field-label">
          From
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(event) => updateFilter(() => setDateFrom(event.target.value))}
          />
        </label>
        <label className="field-label">
          To
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(event) => updateFilter(() => setDateTo(event.target.value))}
          />
        </label>
        <label className="field-label">
          Order
          <select
            value={sortOrder}
            onChange={(event) => updateFilter(() => setSortOrder(event.target.value as 'asc' | 'desc'))}
          >
            <option value="desc">Most recent first</option>
            <option value="asc">Oldest first</option>
          </select>
        </label>
      </section>
      {matches.status === 'loading' || matches.status === 'idle' ? (
        <LoadingState label="Loading match records" />
      ) : matches.status === 'error' ? (
        <ErrorState message={matches.error} onRetry={() => setRetry((value) => value + 1)} />
      ) : matches.data.items.length === 0 ? (
        <EmptyState
          title="No matches match these filters"
          description="Adjust the club or date range to broaden the results."
        />
      ) : (
        <>
          <div className="table-scroll table-panel">
            <table className="data-table match-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Match week</th>
                  <th scope="col">Fixture</th>
                  <th scope="col">Score</th>
                  <th scope="col">Venue</th>
                  <th scope="col">Referee</th>
                </tr>
              </thead>
              <tbody>
                {matches.data.items.map((match) => (
                  <tr key={match.match_id}>
                    <td>{formatDate(match.match_date)}</td>
                    <td>{match.match_week ?? '—'}</td>
                    <td>
                      <Link className="table-link fixture-link" to={`/matches/${match.match_id}`}>
                        <strong>{match.home_team}</strong>
                        <span>v</span>
                        <strong>{match.away_team}</strong>
                      </Link>
                    </td>
                    <td className="score-cell">{match.home_score ?? '—'}–{match.away_score ?? '—'}</td>
                    <td>{match.stadium ?? '—'}</td>
                    <td>{match.referee ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            total={matches.data.total}
            limit={matches.data.limit}
            offset={matches.data.offset}
            onPageChange={setOffset}
          />
        </>
      )}
      {teams.status === 'error' && (
        <p className="field-hint field-error">Club filters could not be loaded: {teams.error}</p>
      )}
      <p className="page-footnote">
        Match details include the score, venue, referee, and lineups. The API does not expose a match-events feed.
      </p>
    </>
  )
}
