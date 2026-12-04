import { apiClient } from './client'
import type { LineupPlayer, Match, Page } from './types'

export interface MatchListParams {
  limit?: number
  offset?: number
  team_id?: number
  season_id?: number
  date_from?: string
  date_to?: string
  sort_order?: 'asc' | 'desc'
}

export async function getMatches(params: MatchListParams = {}): Promise<Page<Match>> {
  const { data } = await apiClient.get<Page<Match>>('/matches', { params })
  return data
}

export async function getMatch(matchId: number): Promise<Match> {
  const { data } = await apiClient.get<Match>(`/matches/${matchId}`)
  return data
}

export async function getMatchLineups(
  matchId: number,
): Promise<{ items: LineupPlayer[] }> {
  const { data } = await apiClient.get<{ items: LineupPlayer[] }>(
    `/matches/${matchId}/lineups`,
  )
  return data
}
