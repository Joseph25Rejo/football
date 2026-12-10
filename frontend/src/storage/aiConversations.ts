import type {
  AgentCandidate,
  AgentDecisionReport,
  AgentShortlist,
  CandidateRecommendation,
  RecruitmentRequirements,
  ScoutResponse,
} from '../api/types'

const storageKey = 'football-intelligence.ai-assistant-history.v1'

export type SavedChatMessage =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; response: ScoutResponse }

export interface SavedConversation {
  id: string
  teamId: number
  teamName: string
  createdAt: string
  updatedAt: string
  messages: SavedChatMessage[]
}

export interface ConversationHistory {
  activeConversationId: string | null
  conversations: SavedConversation[]
}

export function createHistoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function loadConversationHistory(): ConversationHistory {
  if (typeof window === 'undefined') return emptyHistory()

  try {
    const stored = window.localStorage.getItem(storageKey)
    if (!stored) return emptyHistory()

    const parsed: unknown = JSON.parse(stored)
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.conversations)) {
      return emptyHistory()
    }

    const conversations = parsed.conversations
      .map(parseConversation)
      .filter((conversation): conversation is SavedConversation => conversation !== null)
    const activeConversationId = typeof parsed.activeConversationId === 'string'
      && conversations.some((conversation) => conversation.id === parsed.activeConversationId)
      ? parsed.activeConversationId
      : null

    return { activeConversationId, conversations }
  } catch {
    return emptyHistory()
  }
}

export function saveConversationHistory(history: ConversationHistory): boolean {
  if (typeof window === 'undefined') return false

  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ version: 1, ...history }),
    )
    return true
  } catch {
    return false
  }
}

function emptyHistory(): ConversationHistory {
  return { activeConversationId: null, conversations: [] }
}

function parseConversation(value: unknown): SavedConversation | null {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.teamId !== 'number'
    || !Number.isFinite(value.teamId)
    || value.teamId < 1
    || typeof value.teamName !== 'string'
    || !isDate(value.createdAt)
    || !isDate(value.updatedAt)
    || !Array.isArray(value.messages)
  ) {
    return null
  }

  const messages = value.messages
    .map(parseMessage)
    .filter((message): message is SavedChatMessage => message !== null)

  if (!messages.some((message) => message.role === 'user')) return null

  return {
    id: value.id,
    teamId: value.teamId,
    teamName: value.teamName,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    messages,
  }
}

function parseMessage(value: unknown): SavedChatMessage | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.text !== 'string') {
    return null
  }
  if (value.role === 'user') {
    return { id: value.id, role: 'user', text: value.text }
  }
  if (value.role === 'assistant' && isScoutResponse(value.response)) {
    return {
      id: value.id,
      role: 'assistant',
      text: value.text,
      response: value.response,
    }
  }
  return null
}

function isScoutResponse(value: unknown): value is ScoutResponse {
  if (!isRecord(value)) return false
  const requirements = value.recruitment_requirements
  const club = value.club_context
  const shortlist = value.candidate_shortlist
  const decision = value.decision_report

  return isRecruitmentRequirements(requirements)
    && isClubContext(club)
    && isAgentShortlist(shortlist)
    && isAgentDecisionReport(decision)
}

function isRecruitmentRequirements(value: unknown): value is RecruitmentRequirements {
  if (!isRecord(value)) return false
  const roles = ['CB', 'FB', 'CM', 'AM_W', 'ST']
  return (
    (value.target_role === null
      || (typeof value.target_role === 'string' && roles.includes(value.target_role)))
    && typeof value.role_uncertain === 'boolean'
    && isStringArray(value.desired_characteristics)
    && isStringArray(value.tactical_requirements)
    && isStringArray(value.relevant_team_metrics)
    && isStringArray(value.explicit_requirements)
    && isStringArray(value.constraints)
    && isStringArray(value.assumptions)
    && isStringArray(value.missing_information)
    && isStringArray(value.ambiguity_notes)
  )
}

function isClubContext(value: unknown): boolean {
  return (
    isRecord(value)
    && typeof value.team_id === 'number'
    && typeof value.team === 'string'
    && (value.cluster_label === null || typeof value.cluster_label === 'string')
    && isRecordArray(value.role_strengths)
    && isRecordArray(value.weakest_metrics)
    && (value.report_markdown === null || typeof value.report_markdown === 'string')
  )
}

function isAgentShortlist(value: unknown): value is AgentShortlist {
  return (
    isRecord(value)
    && Array.isArray(value.candidates)
    && value.candidates.every(isAgentCandidate)
    && isStringArray(value.data_sources_used)
    && isStringArray(value.limitations)
  )
}

function isAgentCandidate(value: unknown): value is AgentCandidate {
  return (
    isRecord(value)
    && typeof value.player_id === 'number'
    && typeof value.player_name === 'string'
    && (value.team === null || typeof value.team === 'string')
    && (value.role === null || typeof value.role === 'string')
    && isNullableNumber(value.minutes)
    && isNullableNumber(value.candidate_score)
    && isNullableNumber(value.similarity_score)
    && isNullableNumber(value.coverage)
    && (value.low_minutes === null || typeof value.low_minutes === 'boolean')
    && isStringArray(value.strengths)
    && isStringArray(value.weaknesses_or_tradeoffs)
    && typeof value.source === 'string'
    && isRecord(value.supporting_evidence)
  )
}

function isAgentDecisionReport(value: unknown): value is AgentDecisionReport {
  return (
    isRecord(value)
    && typeof value.recruitment_brief_summary === 'string'
    && typeof value.club_context_summary === 'string'
    && isStringArray(value.candidate_comparison)
    && Array.isArray(value.ranked_recommendations)
    && value.ranked_recommendations.every(isCandidateRecommendation)
    && isStringArray(value.reasons)
    && isStringArray(value.tradeoffs_and_risks)
    && isStringArray(value.data_limitations)
    && typeof value.final_conclusion === 'string'
  )
}

function isCandidateRecommendation(value: unknown): value is CandidateRecommendation {
  return (
    isRecord(value)
    && typeof value.player_id === 'number'
    && typeof value.player_name === 'string'
    && typeof value.rank === 'number'
    && isStringArray(value.reasons)
    && isStringArray(value.tradeoffs)
    && ['strong', 'moderate', 'weak'].includes(String(value.evidence_strength))
  )
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number'
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
