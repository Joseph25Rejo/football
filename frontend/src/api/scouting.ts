import { apiClient } from './client'
import type {
  PlayerRole,
  ScoutRequest,
  ScoutResponse,
  SimilarPlayer,
  TeamReport,
  TeamStyle,
  RoleCandidateResponse,
  WeaknessCandidateResponse,
} from './types'

export interface SimilarityParams {
  limit: number
  min_minutes: number
  min_coverage: number
  exclude_same_team: boolean
}

export async function getSimilarPlayers(
  playerId: number,
  params: SimilarityParams,
): Promise<{ items: SimilarPlayer[] }> {
  const { data } = await apiClient.get<{ items: SimilarPlayer[] }>(
    `/scouting/similar/${playerId}`,
    { params },
  )
  return data
}

export async function getScoutingStyles(): Promise<{ items: TeamStyle[] }> {
  const { data } = await apiClient.get<{ items: TeamStyle[] }>('/scouting/team-styles')
  return data
}

export async function getTeamReport(teamId: number): Promise<TeamReport> {
  const { data } = await apiClient.get<TeamReport>(`/scouting/teams/${teamId}/report`)
  return data
}

export async function getRoleCandidates(
  teamId: number,
  role: PlayerRole,
  params: { min_minutes: number; limit: number },
): Promise<RoleCandidateResponse> {
  const { data } = await apiClient.get<RoleCandidateResponse>(
    `/scouting/teams/${teamId}/targets/role/${role}`,
    { params },
  )
  return data
}

export async function getWeaknessCandidates(
  teamId: number,
  metric: string,
  params: { min_minutes: number; limit: number },
): Promise<WeaknessCandidateResponse> {
  const { data } = await apiClient.get<WeaknessCandidateResponse>(
    `/scouting/teams/${teamId}/targets/weakness/${encodeURIComponent(metric)}`,
    { params },
  )
  return data
}

export async function scoutWithAgents(request: ScoutRequest): Promise<ScoutResponse> {
  const { data } = await apiClient.post<ScoutResponse>('/agents/scout', request)
  return data
}
