export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface OverviewStats {
  matches: number
  qualified_players: number
  teams: number
  events: number
}

export type PlayerRole = 'CB' | 'FB' | 'CM' | 'AM_W' | 'ST'
export type ApiScalar = string | number | boolean | null | undefined
export type ApiValue = ApiScalar | string[]

export interface Player {
  player_id: number
  player_name: string
  nickname: string | null
  role: PlayerRole
  primary_position: string | null
  team_id: number | null
  team?: string | null
  minutes: number | null
  matches_played: number | null
  low_minutes: boolean | null
  [key: string]: ApiValue
}

export interface PlayerMatch {
  match_id: number
  player_id: number
  team_id: number
  match_date: string | null
  match_week: number | null
  home_team: string | null
  away_team: string | null
  home_score: number | null
  away_score: number | null
  opponent: string | null
  position: string | null
  minutes: number | null
  passes: number | null
  shots: number | null
  npxg: number | null
  key_passes: number | null
  prog_passes: number | null
  pressures: number | null
  tackles: number | null
  interceptions: number | null
}

export interface Team {
  team_id: number
  team: string
  matches: number | null
  possession_share_mean: number | null
  pass_completion_mean: number | null
  ppda_mean: number | null
  cluster?: number | null
  cluster_label?: string | null
  centroid_distance?: number | null
  nearest_teams?: string | null
  [key: string]: ApiValue
}

export interface TeamMatch {
  match_id: number
  team_id: number
  team: string
  opponent: string | null
  match_date: string | null
  match_week: number | null
  home_team: string | null
  away_team: string | null
  home_score: number | null
  away_score: number | null
  possession_share: number | null
  pass_completion: number | null
  shots_per_100_passes: number | null
}

export interface TeamStyle {
  team_id: number | null
  team: string
  cluster: number | null
  cluster_label: string | null
  centroid_distance: number | null
  nearest_teams: string | null
  pc1: number | null
  pc2: number | null
  pc3: number | null
  pc4: number | null
  pc5: number | null
}

export interface Match {
  match_id: number
  competition_id: number
  season_id: number
  match_date: string | null
  match_week: number | null
  home_team_id: number
  home_team: string
  away_team_id: number
  away_team: string
  home_score: number | null
  away_score: number | null
  stadium: string | null
  referee: string | null
}

export interface LineupPlayer {
  match_id: number
  team_id: number
  team: string
  player_id: number
  player_name: string
  position: string | null
  is_starter: boolean
  played: boolean
  minutes: number | null
  start_minute: number | null
  end_minute: number | null
}

export interface SimilarPlayer {
  player_id: number
  player_name: string
  role: PlayerRole
  minutes: number | null
  similarity: number
  coverage: number | null
  low_minutes: boolean
  most_similar_on: string[]
  biggest_differences: string[]
}

export interface ScoutingCandidate extends Player {
  score: number | null
  rating?: number | null
  fit_score?: number | null
  vs_weakest?: number | null
  coverage?: number | null
  why?: string[] | null
}

export interface RoleCandidateResponse {
  items: ScoutingCandidate[]
  total: number
  weakest_starter_rating: number | null
}

export interface WeaknessCandidateResponse {
  team_id: number
  team: string
  metric: string
  items: ScoutingCandidate[]
  total: number
}

export interface TeamReport {
  team_id: number
  team: string
  report_markdown: string
}

export interface RecruitmentRequirements {
  target_role: PlayerRole | null
  role_uncertain: boolean
  desired_characteristics: string[]
  tactical_requirements: string[]
  relevant_team_metrics: string[]
  explicit_requirements: string[]
  constraints: string[]
  assumptions: string[]
  missing_information: string[]
  ambiguity_notes: string[]
}

export interface AgentClubContext {
  team_id: number
  team: string
  cluster_label: string | null
  role_strengths: Record<string, ApiValue>[]
  weakest_metrics: Record<string, ApiValue>[]
  report_markdown: string | null
}

export interface AgentCandidate {
  player_id: number
  player_name: string
  team: string | null
  role: string | null
  minutes: number | null
  candidate_score: number | null
  similarity_score: number | null
  coverage: number | null
  low_minutes: boolean | null
  strengths: string[]
  weaknesses_or_tradeoffs: string[]
  source: string
  supporting_evidence: Record<string, ApiValue>
}

export interface AgentShortlist {
  candidates: AgentCandidate[]
  data_sources_used: string[]
  limitations: string[]
}

export interface CandidateRecommendation {
  player_id: number
  player_name: string
  rank: number
  reasons: string[]
  tradeoffs: string[]
  evidence_strength: 'strong' | 'moderate' | 'weak'
}

export interface AgentDecisionReport {
  recruitment_brief_summary: string
  club_context_summary: string
  candidate_comparison: string[]
  ranked_recommendations: CandidateRecommendation[]
  reasons: string[]
  tradeoffs_and_risks: string[]
  data_limitations: string[]
  final_conclusion: string
}

export interface ScoutRequest {
  team_id: number
  brief: string
  candidate_limit?: number
  reference_player_id?: number
  min_minutes?: number
}

export interface ScoutResponse {
  recruitment_requirements: RecruitmentRequirements
  club_context: AgentClubContext
  candidate_shortlist: AgentShortlist
  decision_report: AgentDecisionReport
}
