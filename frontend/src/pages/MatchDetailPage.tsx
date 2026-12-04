import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDate, formatMetric } from '../api/format'
import { getMatch, getMatchLineups } from '../api/matches'
import type { LineupPlayer, Match } from '../api/types'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

interface MatchDetailData {
  match: Match
  lineup: LineupPlayer[]
}

export function MatchDetailPage() {
  const { matchId: matchIdText } = useParams()
  const matchId = Number(matchIdText)
  const validId = Number.isInteger(matchId) && matchId > 0
  const [retry, setRetry] = useState(0)
  const resource = useApiResource<MatchDetailData>(
    validId ? `match-detail:${matchId}:${retry}` : null,
    async () => {
      const [match, lineups] = await Promise.all([getMatch(matchId), getMatchLineups(matchId)])
      return { match, lineup: lineups.items }
    },
  )

  const teamGroups = useMemo(() => {
    if (resource.status !== 'success') return []
    const groups = new Map<number, LineupPlayer[]>()
    resource.data.lineup.forEach((player) => {
      const current = groups.get(player.team_id) ?? []
      current.push(player)
      groups.set(player.team_id, current)
    })
    return [...groups.entries()]
  }, [resource])

  if (!validId) {
    return <EmptyState title="Match not found" description="Choose a fixture from the match explorer." />
  }
  if (resource.status === 'loading' || resource.status === 'idle') {
    return <LoadingState label="Loading match detail" />
  }
  if (resource.status === 'error') {
    return <ErrorState message={resource.error} onRetry={() => setRetry((value) => value + 1)} />
  }

  const { match } = resource.data
  return (
    <>
      <div className="breadcrumb"><Link to="/matches">Matches</Link><span>/</span><span>Match week {match.match_week ?? '—'}</span></div>
      <PageHeading
        title={`${match.home_team} v ${match.away_team}`}
        description={`${formatDate(match.match_date)} · Match week ${match.match_week ?? '—'}`}
      />
      <section className="match-scoreboard" aria-label="Match result">
        <div className="score-team">
          <Link to={`/teams/${match.home_team_id}`}>{match.home_team}</Link>
          <span>Home</span>
        </div>
        <div className="score-result">
          <strong>{match.home_score ?? '—'} <span>–</span> {match.away_score ?? '—'}</strong>
          <span>Full-time score</span>
        </div>
        <div className="score-team score-team-away">
          <Link to={`/teams/${match.away_team_id}`}>{match.away_team}</Link>
          <span>Away</span>
        </div>
      </section>
      <div className="match-meta-grid">
        <div><span>Venue</span><strong>{match.stadium ?? 'Not recorded'}</strong></div>
        <div><span>Referee</span><strong>{match.referee ?? 'Not recorded'}</strong></div>
        <div><span>Competition season</span><strong>Premier League · 2015/16</strong></div>
      </div>
      <Panel
        title="Lineups"
        description={`${resource.data.lineup.length} player records returned for this fixture`}
      >
        {resource.data.lineup.length === 0 ? (
          <EmptyState title="Lineups unavailable" description="The API returned no player lineup rows for this match." />
        ) : (
          <div className="lineup-grid">
            {teamGroups.map(([teamId, teamPlayers]) => {
              const teamName = teamPlayers[0]?.team ?? 'Team'
              return (
                <section key={teamId} className="lineup-team">
                  <h3><Link to={`/teams/${teamId}`}>{teamName}</Link></h3>
                  <div className="lineup-group">
                    <h4>Starting players</h4>
                    <LineupTable players={teamPlayers.filter((player) => player.is_starter)} />
                  </div>
                  <div className="lineup-group">
                    <h4>Other lineup records</h4>
                    <LineupTable players={teamPlayers.filter((player) => !player.is_starter)} />
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </Panel>
      <p className="page-footnote">
        This API provides match metadata and lineup-level minutes, position, and participation status. It does not expose event-by-event match statistics.
      </p>
    </>
  )
}

function LineupTable({ players }: { players: LineupPlayer[] }) {
  if (players.length === 0) {
    return <p className="muted-copy">No records in this group.</p>
  }
  return (
    <div className="table-scroll">
      <table className="data-table lineup-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Position</th>
            <th scope="col">Minutes</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {players.map((player) => (
            <tr key={player.player_id}>
              <td><Link className="table-link" to={`/players/${player.player_id}`}>{player.player_name}</Link></td>
              <td>{player.position ?? '—'}</td>
              <td>{formatMetric(player.minutes, 'minutes')}</td>
              <td>{player.played ? 'Played' : 'Did not play'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
