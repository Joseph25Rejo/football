import { apiClient } from './client'
import type { Page, Team, TeamMatch, TeamStyle } from './types'

export interface TeamListParams {
  limit?: number
  offset?: number
  search?: string
  sort_by?: 'team' | 'matches' | 'possession_share_mean' | 'pass_completion_mean' | 'ppda_mean'
  sort_order?: 'asc' | 'desc'
}

export async function getTeams(params: TeamListParams = {}): Promise<Page<Team>> {
  const { data } = await apiClient.get<Page<Team>>('/teams', { params })
  return data
}

export async function getTeam(teamId: number): Promise<Team> {
  const { data } = await apiClient.get<Team>(`/teams/${teamId}`)
  return data
}

export async function getTeamMatches(
  teamId: number,
  limit = 20,
  offset = 0,
): Promise<Page<TeamMatch>> {
  const { data } = await apiClient.get<Page<TeamMatch>>(`/teams/${teamId}/matches`, {
    params: { limit, offset },
  })
  return data
}

export async function getTeamStyles(): Promise<{ items: TeamStyle[] }> {
  const { data } = await apiClient.get<{ items: TeamStyle[] }>('/teams/styles')
  return data
}

export async function compareTeams(teamIds: number[]): Promise<{ teams: Team[] }> {
  const params = new URLSearchParams()
  teamIds.forEach((teamId) => params.append('team_ids', String(teamId)))
  const { data } = await apiClient.get<{ teams: Team[] }>('/teams/compare', { params })
  return data
}
