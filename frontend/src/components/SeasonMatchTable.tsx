import { Link } from 'react-router-dom'
import type { PlayerMatch, TeamMatch } from '../api/types'
import { formatDate, formatMetric } from '../api/format'

export function SeasonMatchTable({
  items,
  type,
}: {
  items: (PlayerMatch | TeamMatch)[]
  type: 'player' | 'team'
}) {
  if (items.length === 0) {
    return <p className="muted-copy">No match records are available for this selection.</p>
  }

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Match</th>
            <th scope="col">Score</th>
            {type === 'player' ? (
              <>
                <th scope="col">Minutes</th>
                <th scope="col">Shots</th>
                <th scope="col">Passes</th>
              </>
            ) : (
              <>
                <th scope="col">Possession</th>
                <th scope="col">Pass completion</th>
                <th scope="col">Shots / 100 passes</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.match_id}>
              <td className="table-date">{formatDate(item.match_date)}</td>
              <td>
                <Link to={`/matches/${item.match_id}`} className="table-link">
                  {item.home_team ?? 'Home'} <span>v</span> {item.away_team ?? 'Away'}
                </Link>
              </td>
              <td className="score-cell">
                {item.home_score ?? '—'}–{item.away_score ?? '—'}
              </td>
              {type === 'player' ? (
                <PlayerMatchCells item={item} />
              ) : (
                <TeamMatchCells item={item} />
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PlayerMatchCells({ item }: { item: PlayerMatch | TeamMatch }) {
  if (!('shots' in item)) {
    return (
      <>
        <td>—</td>
        <td>—</td>
        <td>—</td>
      </>
    )
  }
  return (
    <>
      <td>{formatMetric(item.minutes, 'minutes')}</td>
      <td>{formatMetric(item.shots, 'shots')}</td>
      <td>{formatMetric(item.passes, 'passes')}</td>
    </>
  )
}

function TeamMatchCells({ item }: { item: PlayerMatch | TeamMatch }) {
  if (!('possession_share' in item)) {
    return (
      <>
        <td>—</td>
        <td>—</td>
        <td>—</td>
      </>
    )
  }
  return (
    <>
      <td>{formatMetric(item.possession_share, 'possession_share')}</td>
      <td>{formatMetric(item.pass_completion, 'pass_completion')}</td>
      <td>{formatMetric(item.shots_per_100_passes, 'shots_per_100_passes')}</td>
    </>
  )
}
