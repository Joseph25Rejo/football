import { apiClient } from './client'
import type { Page, Player, PlayerMatch, PlayerRole } from './types'

export interface PlayerListParams {
  limit?: number
  offset?: number
  search?: string
  team_id?: number
  role?: PlayerRole
  sort_by?: 'player_name' | 'minutes' | 'matches_played' | 'shots_p90' | 'pass_attempts_p90'
  sort_order?: 'asc' | 'desc'
}

export async function getPlayers(params: PlayerListParams = {}): Promise<Page<Player>> {
  const { data } = await apiClient.get<Page<Player>>('/players', { params })
  return data
}

export async function getPlayer(playerId: number): Promise<Player> {
  const { data } = await apiClient.get<Player>(`/players/${playerId}`)
  return data
}

export async function getPlayerMatches(
  playerId: number,
  limit = 20,
  offset = 0,
): Promise<Page<PlayerMatch>> {
  const { data } = await apiClient.get<Page<PlayerMatch>>(`/players/${playerId}/matches`, {
    params: { limit, offset },
  })
  return data
}

export async function comparePlayers(playerIds: number[]): Promise<{ players: Player[] }> {
  const { data } = await apiClient.post<{ players: Player[] }>('/scouting/compare', {
    player_ids: playerIds,
  })
  return data
}
