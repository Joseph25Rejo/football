import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUp,
  Bot,
  ChevronRight,
  Eraser,
  LoaderCircle,
  Search,
  Shield,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { getApiErrorMessage } from '../api/client'
import { roleLabel } from '../api/format'
import { scoutWithAgents } from '../api/scouting'
import { getTeams } from '../api/teams'
import type { AgentCandidate, CandidateRecommendation, ScoutResponse } from '../api/types'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  response?: ScoutResponse
  error?: string
}

const suggestedPrompts = [
  'Find a progressive midfielder for this team.',
  'Identify our squad’s biggest weaknesses.',
  'Compare the strongest candidate profiles.',
  'Find a defensively capable full-back.',
]

export function AIAssistantPage() {
  const teams = useApiResource('ai-team-options', () => getTeams({ limit: 100 }))
  const [teamId, setTeamId] = useState('')
  const [brief, setBrief] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)

  const submitBrief = async (prompt = brief) => {
    const text = prompt.trim()
    if (!teamId || !text || loading) return

    const nextId = Date.now()
    setMessages((current) => [
      ...current,
      { id: nextId, role: 'user', text },
    ])
    setBrief('')
    setLoading(true)

    try {
      const response = await scoutWithAgents({
        team_id: Number(teamId),
        brief: text,
        candidate_limit: 8,
        min_minutes: 900,
      })
      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          text: response.decision_report.final_conclusion,
          response,
        },
      ])
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          text: 'The scouting request could not be completed.',
          error: getApiErrorMessage(error),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const teamName = teams.status === 'success'
    ? teams.data.items.find((team) => String(team.team_id) === teamId)?.team
    : undefined

  return (
    <div className="ai-workspace">
      <section className="ai-context-bar" aria-label="Scouting context">
        <div className="ai-context-team">
          <Shield size={15} aria-hidden="true" />
          <label>
            <span>Club context</span>
            <select value={teamId} onChange={(event) => setTeamId(event.target.value)}>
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
        {messages.length > 0 && (
          <button
            type="button"
            className="icon-button ai-clear-button"
            aria-label="Clear conversation"
            onClick={() => setMessages([])}
          >
            <Eraser size={16} aria-hidden="true" />
          </button>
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
        <button
          type="submit"
          className="ai-send-button"
          aria-label="Run scouting analysis"
          disabled={!teamId || !brief.trim() || loading}
        >
          {loading ? <LoaderCircle className="spin" size={17} aria-hidden="true" /> : <ArrowUp size={17} aria-hidden="true" />}
        </button>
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

  if (message.error) {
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

  if (!message.response) {
    return null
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
                <span>{String(metric.metric).replaceAll('_', ' ')}</span>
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
        <span>{candidate.team ?? 'Club unavailable'} · {candidate.role ? roleLabel(candidate.role) : 'Role unavailable'}</span>
      </div>
      <div className="candidate-card-metrics">
        <div><span>Candidate score</span><strong>{candidate.candidate_score === null ? '—' : candidate.candidate_score.toFixed(1)}</strong></div>
        <div><span>Similarity</span><strong>{candidate.similarity_score === null ? '—' : candidate.similarity_score.toFixed(3)}</strong></div>
        <div><span>Minutes</span><strong>{candidate.minutes === null ? '—' : `${Math.round(candidate.minutes).toLocaleString()}m`}</strong></div>
        <div><span>Coverage</span><strong>{candidate.coverage === null ? '—' : `${Math.round(candidate.coverage * 100)}%`}</strong></div>
      </div>
      {candidate.strengths.length > 0 && (
        <div className="candidate-card-evidence">
          <span>Supporting evidence</span>
          <p>{candidate.strengths.join(' · ')}</p>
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
