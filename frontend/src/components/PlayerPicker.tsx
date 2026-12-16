import { Search, X } from 'lucide-react'
import { useState } from 'react'
import { getPlayers } from '../api/players'
import type { Player } from '../api/types'
import { useApiResource } from '../hooks/useApiResource'
import { LoadingState, EmptyState } from './States'

export function PlayerPicker({
  value,
  onSelect,
  onClear,
  excludeIds = [],
  label = 'Search players',
}: {
  value: Player | null
  onSelect: (player: Player) => void
  onClear?: () => void
  excludeIds?: number[]
  label?: string
}) {
  const [search, setSearch] = useState('')
  const [retry, setRetry] = useState(0)
  const query = search.trim()
  const resource = useApiResource(
    query.length >= 2 ? `player-picker:${query}:${retry}` : null,
    () => getPlayers({ search: query, limit: 10, sort_by: 'player_name' }),
  )
  const results = resource.status === 'success'
    ? resource.data.items.filter((player) => !excludeIds.includes(player.player_id))
    : []

  if (value) {
    return (
      <div className="field-label" role="group" aria-label={label}>
        <span>{label}</span>
        <div className="selected-player">
          <span>
            <strong>{value.player_name}</strong>
            <small>{value.team ?? 'Team unavailable'} · {value.role}</small>
          </span>
          {onClear && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove ${value.player_name}`}
              onClick={onClear}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="picker">
      <label className="field-label">
        {label}
        <span className="input-with-icon">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Type at least two characters"
            autoComplete="off"
          />
        </span>
      </label>
      {resource.status === 'loading' && <LoadingState label="Searching players" />}
      {resource.status === 'error' && (
        <div className="field-hint field-error">
          <span>{resource.error}</span>{' '}
          <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      {resource.status === 'success' && (
        <div className="picker-results" role="listbox" aria-label="Player search results">
          {results.map((player) => (
              <button
                type="button"
                role="option"
                aria-selected="false"
                key={player.player_id}
                onClick={() => {
                  onSelect(player)
                  setSearch('')
                }}
              >
                <span>
                  <strong>{player.player_name}</strong>
                  <small>{player.team ?? 'Team unavailable'} · {player.role}</small>
                </span>
                <span className="picker-minutes">
                  {Math.round(player.minutes ?? 0).toLocaleString()} min
                </span>
              </button>
            ))}
          {results.length === 0 && (
            <EmptyState
              title={resource.data.items.length === 0 ? 'No players found' : 'Players already selected'}
              description={resource.data.items.length === 0 ? 'Try a different name.' : 'Search for another player.'}
            />
          )}
        </div>
      )}
      {query.length < 2 && <p className="field-hint">Search the historical player dataset.</p>}
    </div>
  )
}
