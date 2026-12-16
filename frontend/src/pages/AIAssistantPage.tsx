import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronRight,
  History,
  LoaderCircle,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react'
import { getApiErrorMessage } from '../api/client'
import { roleGroupClass, roleLabel } from '../api/format'
import { scoutWithAgents } from '../api/scouting'
import { getTeams } from '../api/teams'
import type { AgentCandidate, CandidateRecommendation } from '../api/types'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'
import {
  createHistoryId,
  loadConversationHistory,
  saveConversationHistory,
  type ConversationHistory,
  type SavedChatMessage,
} from '../storage/aiConversations'

type ChatMessage = SavedChatMessage | {
  id: string
  role: 'assistant'
  text: string
  error: string
}

const suggestedPrompts = [
  'Find a progressive midfielder for this team.',
  'Identify our squad’s biggest weaknesses.',
  'Compare the strongest candidate profiles.',
  'Find a defensively capable full-back.',
]

export function AIAssistantPage() {
  const teams = useApiResource('ai-team-options', () => getTeams({ limit: 100 }))
  const [history, setHistory] = useState<ConversationHistory>(() => loadConversationHistory())
  const [newTeamId, setNewTeamId] = useState('')
  const [brief, setBrief] = useState('')
  const [transientMessages, setTransientMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [historySaved, setHistorySaved] = useState(true)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyQuery, setHistoryQuery] = useState('')
  const composerRef = useRef<HTMLFormElement>(null)
  const previousMessageCount = useRef(0)

  const activeConversation = history.conversations.find(
    (conversation) => conversation.id === history.activeConversationId,
  ) ?? null
  const teamId = activeConversation ? String(activeConversation.teamId) : newTeamId
  const messages: ChatMessage[] = [
    ...(activeConversation?.messages ?? []),
    ...transientMessages,
  ]

  useEffect(() => {
    setHistorySaved(saveConversationHistory(history))
  }, [history])

  // Bring a freshly arrived answer into view without jumping on first load
  // of a saved conversation.
  useEffect(() => {
    const grew = messages.length > previousMessageCount.current
    previousMessageCount.current = messages.length
    if (!grew || previousMessageCount.current <= 1) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    composerRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'end',
    })
  }, [messages.length])

  const submitBrief = async (prompt = brief) => {
    const text = prompt.trim()
    if (!teamId || !text || loading) return

    const now = new Date().toISOString()
    const conversationId = activeConversation?.id ?? createHistoryId()
    const conversationTeamId = activeConversation?.teamId ?? Number(teamId)
    const conversationTeamName = activeConversation?.teamName ?? teamName ?? `Team ${teamId}`
    const createdAt = activeConversation?.createdAt ?? now
    const userMessage: SavedChatMessage = {
      id: createHistoryId(),
      role: 'user',
      text,
    }

    setHistory((current) => {
      const existing = current.conversations.find(
        (conversation) => conversation.id === conversationId,
      )
      const conversation = existing
        ? {
          ...existing,
          updatedAt: now,
          messages: [...existing.messages, userMessage],
        }
        : {
          id: conversationId,
          teamId: conversationTeamId,
          teamName: conversationTeamName,
          createdAt,
          updatedAt: now,
          messages: [userMessage],
        }

      return {
        activeConversationId: conversationId,
        conversations: existing
          ? current.conversations.map((item) => item.id === conversationId ? conversation : item)
          : [conversation, ...current.conversations],
      }
    })
    setTransientMessages([])
    setBrief('')
    setLoading(true)

    try {
      const response = await scoutWithAgents({
        team_id: conversationTeamId,
        brief: text,
        candidate_limit: 8,
        min_minutes: 900,
      })
      const assistantMessage: SavedChatMessage = {
        id: createHistoryId(),
        role: 'assistant',
        text: response.decision_report.final_conclusion,
        response,
      }
      const updatedAt = new Date().toISOString()
      setHistory((current) => ({
        ...current,
        conversations: current.conversations.map((conversation) =>
          conversation.id === conversationId
            ? {
              ...conversation,
              teamName: response.club_context.team,
              updatedAt,
              messages: [...conversation.messages, assistantMessage],
            }
            : conversation,
        ),
      }))
    } catch (error) {
      setTransientMessages((current) => [
        ...current,
        {
          id: createHistoryId(),
          role: 'assistant',
          text: 'The scouting request could not be completed.',
          error: getApiErrorMessage(error),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const selectedTeamName = teams.status === 'success'
    ? teams.data.items.find((team) => String(team.team_id) === teamId)?.team
    : undefined
  const teamName = activeConversation?.teamName ?? selectedTeamName
  const pastConversations = [...history.conversations].sort(
    (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
  )
  const historyFilter = historyQuery.trim().toLowerCase()
  const visibleConversations = historyFilter
    ? pastConversations.filter((conversation) =>
        `${conversationTitle(conversation)} ${conversation.teamName}`
          .toLowerCase()
          .includes(historyFilter))
    : pastConversations

  const startNewConversation = () => {
    setNewTeamId(teamId)
    setHistory((current) => ({ ...current, activeConversationId: null }))
    setTransientMessages([])
    setBrief('')
  }

  const selectConversation = (conversationId: string) => {
    setHistory((current) => ({ ...current, activeConversationId: conversationId }))
    setTransientMessages([])
    setBrief('')
    setHistoryOpen(false)
  }

  const deleteConversation = (conversationId: string) => {
    const deleted = history.conversations.find(
      (conversation) => conversation.id === conversationId,
    )
    if (!deleted) return
    if (!window.confirm(`Delete “${conversationTitle(deleted)}”? This cannot be undone.`)) return

    if (history.activeConversationId === conversationId) {
      setNewTeamId(String(deleted.teamId))
      setTransientMessages([])
      setBrief('')
    }
    setHistory((current) => ({
      activeConversationId: current.activeConversationId === conversationId
        ? null
        : current.activeConversationId,
      conversations: current.conversations.filter(
        (conversation) => conversation.id !== conversationId,
      ),
    }))
  }

  const clearHistory = () => {
    if (!window.confirm('Delete all saved scouting conversations from this browser?')) return
    setHistory({ activeConversationId: null, conversations: [] })
    setNewTeamId('')
    setTransientMessages([])
    setBrief('')
  }

  return (
    <div className="ai-workspace">
      <section className="ai-context-bar" aria-label="Scouting context">
        <div className="ai-context-team">
          <Shield size={15} aria-hidden="true" />
          <label>
            <span>Club context</span>
            <select
              value={teamId}
              disabled={loading}
              onChange={(event) => {
                if (activeConversation) {
                  setHistory((current) => ({ ...current, activeConversationId: null }))
                  setTransientMessages([])
                  setBrief('')
                }
                setNewTeamId(event.target.value)
              }}
            >
              <option value="">Select a club</option>
              {teams.status === 'success' && teams.data.items.map((team) => (
                <option key={team.team_id} value={team.team_id}>{team.team}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="ai-context-season">
          <span className="status-dot" aria-hidden="true" />
          Premier League · 2015/16 · Historical
        </div>
      </section>

      <section className="ai-history" aria-labelledby="ai-history-title">
        <div className="ai-history-heading">
          <button
            type="button"
            className="ai-history-toggle"
            aria-expanded={historyOpen}
            aria-controls="ai-history-panel"
            onClick={() => setHistoryOpen((open) => !open)}
          >
            <History size={16} aria-hidden="true" />
            <span id="ai-history-title">Past history</span>
            <span className="ai-history-count">
              {pastConversations.length === 0
                ? 'None yet'
                : `${pastConversations.length} saved`}
            </span>
            <ChevronDown
              size={15}
              className={historyOpen ? 'ai-history-chevron open' : 'ai-history-chevron'}
              aria-hidden="true"
            />
          </button>
          <div className="ai-history-actions">
            <button
              type="button"
              className="ai-history-action"
              disabled={loading}
              onClick={startNewConversation}
            >
              <Plus size={15} aria-hidden="true" />
              New conversation
            </button>
            {historyOpen && pastConversations.length > 0 && (
              <button
                type="button"
                className="ai-history-action ai-history-clear"
                disabled={loading}
                onClick={clearHistory}
              >
                <Trash2 size={15} aria-hidden="true" />
                Clear history
              </button>
            )}
          </div>
        </div>
        {historyOpen && (
          <div className="ai-history-panel" id="ai-history-panel">
            {pastConversations.length > 5 && (
              <div className="ai-history-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={historyQuery}
                  placeholder="Search by brief or club…"
                  aria-label="Search saved conversations"
                  onChange={(event) => setHistoryQuery(event.target.value)}
                />
              </div>
            )}
            {visibleConversations.length > 0 ? (
              <ul className="ai-history-list">
                {visibleConversations.map((conversation) => (
                  <li
                    className={conversation.id === history.activeConversationId ? 'active' : ''}
                    key={conversation.id}
                  >
                    <button
                      type="button"
                      className="ai-history-open"
                      aria-current={conversation.id === history.activeConversationId ? 'true' : undefined}
                      disabled={loading}
                      onClick={() => selectConversation(conversation.id)}
                    >
                      <strong>{conversationTitle(conversation)}</strong>
                      <span>{conversation.teamName} · {formatConversationDate(conversation.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      className="icon-button ai-history-delete"
                      aria-label={`Delete ${conversationTitle(conversation)}`}
                      disabled={loading}
                      onClick={() => deleteConversation(conversation.id)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ai-history-empty">
                {historyFilter
                  ? 'No saved conversations match your search.'
                  : 'Your saved scouting conversations will appear here.'}
              </p>
            )}
            {!historySaved && (
              <p className="ai-history-notice" role="status">
                Conversation history could not be saved in this browser.
              </p>
            )}
          </div>
        )}
      </section>

      {messages.length === 0 ? (
        <section className="ai-welcome" aria-label="AI scouting assistant">
          <div className="ai-welcome-mark" aria-hidden="true">
            <Sparkles size={22} strokeWidth={1.6} />
          </div>
          <h1>What should we investigate?</h1>
          <p>
            Search the existing scouting evidence for a {teamName ? `${teamName} recruitment` : 'club recruitment'} brief.
          </p>
          <div className="suggested-prompts" aria-label="Suggested prompts">
            {suggestedPrompts.map((prompt) => (
              <button
                type="button"
                key={prompt}
                onClick={() => {
                  setBrief(prompt)
                  void submitBrief(prompt)
                }}
                disabled={!teamId || loading}
              >
                <Search size={15} aria-hidden="true" />
                <span>{prompt}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
          {teams.status === 'loading' && <LoadingState label="Loading club context" />}
          {teams.status === 'error' && <ErrorState message={teams.error} />}
        </section>
      ) : (
        <section className="conversation" aria-label="Scouting conversation" aria-live="polite">
          {messages.map((message) => (
            <ChatMessageView key={message.id} message={message} />
          ))}
          {loading && (
            <div className="chat-message assistant-message">
              <div className="chat-avatar"><Bot size={16} aria-hidden="true" /></div>
              <div className="chat-loading">
                <LoaderCircle className="spin" size={16} aria-hidden="true" />
                <span>Analysing the recruitment brief and candidate evidence</span>
              </div>
            </div>
          )}
        </section>
      )}

      <form
        className="ai-composer"
        ref={composerRef}
        onSubmit={(event) => {
          event.preventDefault()
          void submitBrief()
        }}
      >
        <textarea
          value={brief}
          rows={3}
          placeholder={teamId ? 'Ask about squad gaps, candidate profiles or player evidence…' : 'Select a club, then describe the recruitment brief…'}
          aria-label="Recruitment brief"
          onChange={(event) => setBrief(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void submitBrief()
            }
          }}
        />
        <div className="ai-composer-footer">
          <span className="ai-composer-hint">Enter to send · Shift + Enter for a new line</span>
          <button
            type="submit"
            className="ai-send-button"
            aria-label="Run scouting analysis"
            disabled={!teamId || !brief.trim() || loading}
          >
            {loading ? <LoaderCircle className="spin" size={17} aria-hidden="true" /> : <ArrowUp size={17} aria-hidden="true" />}
            <span>{loading ? 'Analysing…' : 'Ask'}</span>
          </button>
        </div>
      </form>
      <p className="ai-disclaimer">
        Historical analysis only. Similarity and ranking outputs are descriptive, not quality, availability or future-performance predictions.
      </p>
    </div>
  )
}

function ChatMessageView({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="chat-message user-message">
        <div className="chat-avatar"><UserRound size={15} aria-hidden="true" /></div>
        <div className="chat-bubble">{message.text}</div>
      </div>
    )
  }

  if ('error' in message) {
    return (
      <div className="chat-message assistant-message">
        <div className="chat-avatar"><Bot size={16} aria-hidden="true" /></div>
        <div className="chat-bubble chat-error">
          <strong>{message.text}</strong>
          <p>{message.error}</p>
        </div>
      </div>
    )
  }

  const { recruitment_requirements, club_context, candidate_shortlist, decision_report } = message.response
  return (
    <div className="chat-message assistant-message">
      <div className="chat-avatar"><Bot size={16} aria-hidden="true" /></div>
      <div className="agent-response">
        <div className="agent-summary">
          <span>Recruitment analysis</span>
          <h2>{decision_report.recruitment_brief_summary || 'Recruitment brief analysed'}</h2>
          <p>{decision_report.final_conclusion}</p>
        </div>

        <div className="response-grid">
          <section className="response-section">
            <h3>Recruitment specification</h3>
            <dl className="spec-list">
              <div>
                <dt>Role</dt>
                <dd>{recruitment_requirements.target_role
                  ? roleLabel(recruitment_requirements.target_role)
                  : 'Unclear — role not assumed'}</dd>
              </div>
              {recruitment_requirements.explicit_requirements.map((item) => (
                <div key={item}><dt>Explicit</dt><dd>{item}</dd></div>
              ))}
              {recruitment_requirements.desired_characteristics.map((item) => (
                <div key={item}><dt>Characteristic</dt><dd>{item}</dd></div>
              ))}
            </dl>
          </section>

          <section className="response-section">
            <h3>Club context</h3>
            <strong className="club-context-name">{club_context.team}</strong>
            {club_context.cluster_label && <p>{club_context.cluster_label}</p>}
            {club_context.weakest_metrics.slice(0, 3).map((metric) => (
              <div className="context-metric" key={String(metric.metric)}>
                <span>{humanizeMetric(String(metric.metric))}</span>
                <strong>{String(metric.rank ?? '—')} / {String(metric.of ?? '—')}</strong>
              </div>
            ))}
          </section>
        </div>

        <section className="candidate-section">
          <div className="candidate-section-heading">
            <h3>Candidate evidence</h3>
            <span>{candidate_shortlist.candidates.length} profiles</span>
          </div>
          {candidate_shortlist.candidates.length === 0 ? (
            <EmptyState
              title="No candidates met the analytical filters"
              description="The available role, minutes or weakness mappings returned no qualifying player."
            />
          ) : (
            <div className="agent-candidate-grid">
              {decision_report.ranked_recommendations.map((recommendation) => {
                const candidate = candidate_shortlist.candidates.find(
                  (item) => item.player_id === recommendation.player_id,
                )
                return candidate
                  ? <CandidateCard key={candidate.player_id} candidate={candidate} recommendation={recommendation} />
                  : null
              })}
              {candidate_shortlist.candidates
                .filter((candidate) =>
                  !decision_report.ranked_recommendations.some(
                    (recommendation) => recommendation.player_id === candidate.player_id,
                  ))
                .map((candidate) => <CandidateCard key={candidate.player_id} candidate={candidate} />)}
            </div>
          )}
        </section>

        {(decision_report.tradeoffs_and_risks.length > 0 || decision_report.data_limitations.length > 0) && (
          <section className="agent-caveats">
            {decision_report.tradeoffs_and_risks.length > 0 && (
              <div>
                <h3>Trade-offs and risks</h3>
                <ul>{decision_report.tradeoffs_and_risks.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            )}
            {decision_report.data_limitations.length > 0 && (
              <div>
                <h3>Data limitations</h3>
                <ul>
                  {[...candidate_shortlist.limitations, ...decision_report.data_limitations]
                    .filter((item, index, items) => items.indexOf(item) === index)
                    .map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

function conversationTitle(conversation: ConversationHistory['conversations'][number]): string {
  const firstBrief = conversation.messages.find((message) => message.role === 'user')?.text
  const title = firstBrief?.trim().replace(/\s+/g, ' ')
  if (!title) return 'Scouting conversation'
  return title.length > 68 ? `${title.slice(0, 65)}…` : title
}

function formatConversationDate(value: string): string {
  const date = new Date(value)
  const now = new Date()
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (daysAgo === 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo > 1 && daysAgo < 7) return `${daysAgo} days ago`
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function humanizeMetric(name: string): string {
  return name
    .replace(/_p90$/, ' (per 90)')
    .replaceAll('_', ' ')
    .replace(/\bnp xg\b/i, 'non-penalty xG')
    .replace(/\bxg\b/i, 'xG')
    .replace(/\bnpxg\b/i, 'non-penalty xG')
}

function CandidateMetric({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <span>{label}</span>
      {value === null
        ? <strong className="is-empty">—</strong>
        : <strong>{value}</strong>}
    </div>
  )
}

function CandidateCard({
  candidate,
  recommendation,
}: {
  candidate: AgentCandidate
  recommendation?: CandidateRecommendation
}) {
  const rank = recommendation?.rank
  return (
    <Link className="agent-candidate-card" to={`/players/${candidate.player_id}`}>
      <div className="candidate-card-top">
        <span className="candidate-rank">{rank ? `#${rank}` : 'Evidence'}</span>
        {recommendation?.evidence_strength && (
          <span className={`evidence-strength ${recommendation.evidence_strength}`}>
            {recommendation.evidence_strength} evidence
          </span>
        )}
      </div>
      <div className="candidate-card-name">
        <strong>{candidate.player_name}</strong>
        <span>
          {candidate.team ?? 'Club unavailable'}
          <span className={`candidate-role-chip ${roleGroupClass(candidate.role)}`}>
            {candidate.role ? roleLabel(candidate.role) : 'Role unavailable'}
          </span>
        </span>
      </div>
      <div className="candidate-card-metrics">
        <CandidateMetric label="Candidate score" value={candidate.candidate_score === null ? null : candidate.candidate_score.toFixed(1)} />
        <CandidateMetric label="Similarity" value={candidate.similarity_score === null ? null : candidate.similarity_score.toFixed(3)} />
        <CandidateMetric label="Minutes" value={candidate.minutes === null ? null : `${Math.round(candidate.minutes).toLocaleString()}m`} />
        <CandidateMetric label="Coverage" value={candidate.coverage === null ? null : `${Math.round(candidate.coverage * 100)}%`} />
      </div>
      {candidate.strengths.length > 0 && (
        <div className="candidate-card-evidence">
          <span>Supporting evidence</span>
          <p>{candidate.strengths.map(humanizeMetric).join(' · ')}</p>
        </div>
      )}
      {recommendation?.reasons && recommendation.reasons.length > 0 && (
        <div className="candidate-card-reasons">
          {recommendation.reasons.slice(0, 2).map((reason) => <p key={reason}>{reason}</p>)}
        </div>
      )}
      <span className="candidate-card-link">Open player profile <ChevronRight size={13} aria-hidden="true" /></span>
    </Link>
  )
}
