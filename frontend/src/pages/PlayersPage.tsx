import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatMetric, roleGroupClass, roleLabel, roleOptions } from '../api/format'
import { getPlayers, type PlayerListParams } from '../api/players'
import { getTeams } from '../api/teams'
import type { Player, PlayerRole } from '../api/types'
import { Pagination } from '../components/Pagination'
import { PageHeading } from '../components/PageHeading'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

const pageSize = 20

export function PlayersPage() {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [role, setRole] = useState<PlayerRole | ''>('')
  const [teamId, setTeamId] = useState('')
  const [sortBy, setSortBy] = useState<NonNullable<PlayerListParams['sort_by']>>('player_name')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [offset, setOffset] = useState(0)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const params: PlayerListParams = {
    limit: pageSize,
    offset,
    search: debouncedSearch || undefined,
    team_id: teamId ? Number(teamId) : undefined,
    role: role || undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
  }
  const queryKey = JSON.stringify({ ...params, retry })
  const players = useApiResource(queryKey, () => getPlayers(params))
  const teams = useApiResource('player-team-options', () => getTeams({ limit: 100 }))

  function resetOffset<T>(setter: (value: T) => void, value: T) {
    setter(value)
    setOffset(0)
  }

  return (
    <>
      <PageHeading
        title="Players"
        description="Find qualified players by role, club, and the season metrics available in the dataset."
        actions={<span className="record-count">{players.status === 'success' ? `${players.data.total} records` : '2015/16'}</span>}
      />
      <section className="filter-bar" aria-label="Player filters">
        <label className="field-label search-field">
          Search players
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setOffset(0)
            }}
            placeholder="Name or nickname"
          />
        </label>
        <label className="field-label">
          Role
          <select
            value={role}
            onChange={(event) => resetOffset(setRole, event.target.value as PlayerRole | '')}
          >
            <option value="">All roles</option>
            {roleOptions.map((option) => (
              <option value={option.value} key={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Club
          <select
            value={teamId}
            onChange={(event) => resetOffset(setTeamId, event.target.value)}
          >
            <option value="">All clubs</option>
            {teams.status === 'success' && teams.data.items.map((team) => (
              <option value={team.team_id} key={team.team_id}>{team.team}</option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Sort by
          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(event) => {
              const [nextSort, nextOrder] = event.target.value.split(':') as [
                NonNullable<PlayerListParams['sort_by']>,
                'asc' | 'desc',
              ]
              setSortBy(nextSort)
              setSortOrder(nextOrder)
              setOffset(0)
            }}
          >
            <option value="player_name:asc">Name A–Z</option>
            <option value="player_name:desc">Name Z–A</option>
            <option value="minutes:desc">Minutes · high to low</option>
            <option value="matches_played:desc">Appearances · high to low</option>
            <option value="shots_p90:desc">Shots / 90 · high to low</option>
            <option value="pass_attempts_p90:desc">Pass attempts / 90 · high to low</option>
          </select>
        </label>
      </section>

      {teams.status === 'error' && (
        <p className="field-hint field-error">Club filters could not be loaded: {teams.error}</p>
      )}
      {players.status === 'loading' || players.status === 'idle' ? (
        <LoadingState label="Loading player records" />
      ) : players.status === 'error' ? (
        <ErrorState
          message={players.error}
          onRetry={() => setRetry((value) => value + 1)}
        />
      ) : players.data.items.length === 0 ? (
        <EmptyState
          title="No players match these filters"
          description="Adjust the search or clear a filter to broaden the results."
        />
      ) : (
        <>
          <div className="table-scroll table-panel">
            <table className="data-table player-table">
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Club</th>
                  <th scope="col">Role</th>
                  <th scope="col">Minutes</th>
                  <th scope="col">Matches</th>
                  <th scope="col">Pass attempts / 90</th>
                  <th scope="col">Shots / 90</th>
                </tr>
              </thead>
              <tbody>
                {players.data.items.map((player: Player) => (
                  <tr key={player.player_id}>
                    <td>
                      <Link className="player-name-link" to={`/players/${player.player_id}`}>
                        <strong>{player.nickname || player.player_name}</strong>
                        {player.nickname && <small>{player.player_name}</small>}
                      </Link>
                    </td>
                    <td>
                      <Link className="table-link" to={`/teams/${player.team_id}`}>
                        {player.team ?? '—'}
                      </Link>
                    </td>
                    <td><span className={`role-tag ${roleGroupClass(player.role)}`}>{roleLabel(player.role)}</span></td>
                    <td className="numeric-cell">{formatMetric(player.minutes, 'minutes')}</td>
                    <td className="numeric-cell">{formatMetric(player.matches_played, 'matches_played')}</td>
                    <td className="numeric-cell">{formatMetric(typeof player.pass_attempts_p90 === 'number' ? player.pass_attempts_p90 : null, 'pass_attempts_p90')}</td>
                    <td className="numeric-cell">{formatMetric(typeof player.shots_p90 === 'number' ? player.shots_p90 : null, 'shots_p90')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            total={players.data.total}
            limit={players.data.limit}
            offset={players.data.offset}
            onPageChange={setOffset}
          />
        </>
      )}
      <p className="page-footnote">
        Player metrics are season aggregates. A qualified player is not necessarily a guaranteed starter.
      </p>
    </>
  )
}
