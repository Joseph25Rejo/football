import { useState } from 'react'
import { FileText, GitCompareArrows, ListOrdered, ScanLine, type LucideIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatMetric, metricLabel, roleLabel, roleOptions } from '../api/format'
import { getTeams } from '../api/teams'
import {
  getRoleCandidates,
  getScoutingStyles,
  getSimilarPlayers,
  getTeamReport,
  getWeaknessCandidates,
  type SimilarityParams,
} from '../api/scouting'
import type {
  Player,
  PlayerRole,
  RoleCandidateResponse,
  ScoutingCandidate,
  SimilarPlayer,
  TeamStyle,
  WeaknessCandidateResponse,
} from '../api/types'
import { MetricValue } from '../components/MetricValue'
import { PageHeading } from '../components/PageHeading'
import { Panel } from '../components/Panel'
import { PlayerPicker } from '../components/PlayerPicker'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useApiResource } from '../hooks/useApiResource'

type WorkspaceTab = 'similarity' | 'targets' | 'styles' | 'report'
type TargetRequest =
  | { kind: 'role'; teamId: number; role: PlayerRole; minMinutes: number; limit: number }
  | { kind: 'weakness'; teamId: number; metric: string; minMinutes: number; limit: number }

const weaknessMetrics = [
  'shots_per_100_passes',
  'npxg_per_shot',
  'box_shot_share',
  'mean_shot_distance',
  'prog_actions_per_100_passes',
  'final_third_entries_per_100_passes',
  'zone14_entries_per_100_passes',
  'ppda',
  'high_regain_share',
  'turnovers_per_100_passes',
  'own_half_loss_share',
  'pass_completion',
  'pressured_pass_completion',
]

const tabs: { id: WorkspaceTab; label: string; icon: LucideIcon }[] = [
  { id: 'similarity', label: 'Player similarity', icon: GitCompareArrows },
  { id: 'targets', label: 'Candidate rankings', icon: ListOrdered },
  { id: 'styles', label: 'Team styles', icon: ScanLine },
  { id: 'report', label: 'Club report', icon: FileText },
]

const tabParam = (value: string | null): WorkspaceTab =>
  tabs.some((tab) => tab.id === value) ? value as WorkspaceTab : 'similarity'

export function ScoutingWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState<WorkspaceTab>(() => tabParam(searchParams.get('tab')))
  const [referencePlayer, setReferencePlayer] = useState<Player | null>(null)
  const [similarityInput, setSimilarityInput] = useState<SimilarityParams>({
    limit: 10,
    min_minutes: 900,
    min_coverage: 0.7,
    exclude_same_team: true,
  })
  const [similarityRequest, setSimilarityRequest] = useState<{
    playerId: number
    params: SimilarityParams
  } | null>(null)
  const [targetRequest, setTargetRequest] = useState<TargetRequest | null>(null)
  const [reportTeamId, setReportTeamId] = useState('')
  const [reportRequestId, setReportRequestId] = useState<number | null>(null)

  const teams = useApiResource('scouting-team-options', () => getTeams({ limit: 100 }))
  const similarityKey = similarityRequest
    ? `similarity:${similarityRequest.playerId}:${JSON.stringify(similarityRequest.params)}`
    : null
  const similarity = useApiResource(similarityKey, () =>
    similarityRequest
      ? getSimilarPlayers(similarityRequest.playerId, similarityRequest.params)
      : Promise.resolve({ items: [] as SimilarPlayer[] }),
  )
  const targetKey = targetRequest
    ? `target:${JSON.stringify(targetRequest)}`
    : null
  const candidates = useApiResource<
    RoleCandidateResponse | WeaknessCandidateResponse | null
  >(targetKey, async () => {
    if (!targetRequest) return null
    if (targetRequest.kind === 'role') {
      return await getRoleCandidates(targetRequest.teamId, targetRequest.role, {
        min_minutes: targetRequest.minMinutes,
        limit: targetRequest.limit,
      })
    }
    return await getWeaknessCandidates(targetRequest.teamId, targetRequest.metric, {
      min_minutes: targetRequest.minMinutes,
      limit: targetRequest.limit,
    })
  })
  const styleResource = useApiResource<{ items: TeamStyle[] }>(
    tab === 'styles' ? 'scouting-styles' : null,
    getScoutingStyles,
  )
  const reportKey = reportRequestId ? `team-report:${reportRequestId}` : null
  const report = useApiResource(
    reportKey,
    () => reportRequestId ? getTeamReport(reportRequestId) : Promise.reject(new Error('Choose a club first.')),
  )

  function chooseTab(nextTab: WorkspaceTab) {
    setTab(nextTab)
    setSearchParams(nextTab === 'similarity' ? {} : { tab: nextTab }, { replace: true })
  }

  return (
    <section className="scouting-desk">
      <div className="scouting-index">
      <PageHeading
        title="Scouting workspace"
        description="Use the existing similarity, ranking, style, and club-report analyses as descriptive evidence."
      />
      <div className="workspace-tabs" role="tablist" aria-label="Scouting tools">
        {tabs.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`workspace-panel-${item.id}`}
            id={`workspace-tab-${item.id}`}
            className={tab === item.id ? 'workspace-tab active' : 'workspace-tab'}
            key={item.id}
            onClick={() => chooseTab(item.id)}
          >
            <item.icon size={17} aria-hidden="true" />{item.label}
          </button>
        ))}
      </div>
      </div>
      <div
        id={`workspace-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`workspace-tab-${tab}`}
        className="workspace-panel"
      >
        {tab === 'similarity' && (
          <SimilarityPanel
            referencePlayer={referencePlayer}
            setReferencePlayer={setReferencePlayer}
            input={similarityInput}
            setInput={setSimilarityInput}
            request={similarityRequest}
            setRequest={setSimilarityRequest}
            resource={similarity}
          />
        )}
        {tab === 'targets' && (
          <TargetPanel
            teams={teams.status === 'success' ? teams.data.items : []}
            teamsError={teams.status === 'error' ? teams.error : null}
            request={targetRequest}
            setRequest={setTargetRequest}
            resource={candidates}
          />
        )}
        {tab === 'styles' && <StylesPanel resource={styleResource} />}
        {tab === 'report' && (
          <ReportPanel
            teams={teams.status === 'success' ? teams.data.items : []}
            teamsError={teams.status === 'error' ? teams.error : null}
            selectedTeamId={reportTeamId}
            setSelectedTeamId={setReportTeamId}
            requestId={reportRequestId}
            setRequestId={setReportRequestId}
            resource={report}
          />
        )}
      </div>
      <p className="page-footnote">
        All outputs are descriptive. Rankings and similarity scores do not predict performance or guarantee recruitment fit.
      </p>
    </section>
  )
}

function SimilarityPanel({
  referencePlayer,
  setReferencePlayer,
  input,
  setInput,
  request,
  setRequest,
  resource,
}: {
  referencePlayer: Player | null
  setReferencePlayer: (player: Player | null) => void
  input: SimilarityParams
  setInput: (params: SimilarityParams) => void
  request: { playerId: number; params: SimilarityParams } | null
  setRequest: (value: { playerId: number; params: SimilarityParams } | null) => void
  resource: ReturnType<typeof useApiResource<{ items: SimilarPlayer[] }>>
}) {
  return (
    <Panel title="Player similarity" description="Find same-role players with similar measured season profiles">
      <div className="workspace-form similarity-form">
        <PlayerPicker
          value={referencePlayer}
          onSelect={setReferencePlayer}
          onClear={() => {
            setReferencePlayer(null)
            setRequest(null)
          }}
          label="Reference player"
        />
        <label className="field-label">
          Minimum minutes
          <input
            type="number"
            min="0"
            step="100"
            value={input.min_minutes}
            onChange={(event) => setInput({ ...input, min_minutes: Number(event.target.value) })}
          />
        </label>
        <label className="field-label">
          Minimum feature coverage
          <select
            value={input.min_coverage}
            onChange={(event) => setInput({ ...input, min_coverage: Number(event.target.value) })}
          >
            <option value="0.5">50%</option>
            <option value="0.7">70%</option>
            <option value="0.8">80%</option>
            <option value="0.9">90%</option>
          </select>
        </label>
        <label className="field-label">
          Results
          <select
            value={input.limit}
            onChange={(event) => setInput({ ...input, limit: Number(event.target.value) })}
          >
            {[5, 10, 20, 50].map((limit) => <option value={limit} key={limit}>{limit}</option>)}
          </select>
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={input.exclude_same_team}
            onChange={(event) => setInput({ ...input, exclude_same_team: event.target.checked })}
          />
          Exclude players from the same club
        </label>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="button button-primary"
          disabled={!referencePlayer}
          onClick={() => referencePlayer && setRequest({
            playerId: referencePlayer.player_id,
            params: input,
          })}
        >
          Find similar players
        </button>
      </div>
      {resource.status === 'loading' && <LoadingState label="Finding similar profiles" />}
      {resource.status === 'error' && <ErrorState message={resource.error} />}
      {resource.status === 'success' && resource.data.items.length === 0 && (
        <EmptyState title="No similar players found" description="Try lowering the minutes or feature-coverage threshold." />
      )}
      {resource.status === 'success' && resource.data.items.length > 0 && (
        <SimilarityResults items={resource.data.items} />
      )}
      {request && resource.status === 'idle' && <LoadingState label="Preparing similarity search" />}
    </Panel>
  )
}

function SimilarityResults({ items }: { items: SimilarPlayer[] }) {
  return (
    <div className="candidate-list">
      <div className="candidate-list-heading">
        <span>{items.length} candidates</span>
        <span>Ranked by backend similarity score</span>
      </div>
      {items.map((player, index) => (
        <article className="candidate-row similarity-row" key={player.player_id}>
          <span className="candidate-rank">{String(index + 1).padStart(2, '0')}</span>
          <div className="candidate-identity">
            <Link to={`/players/${player.player_id}`} className="candidate-name">{player.player_name}</Link>
            <span>{roleLabel(player.role)} · {Math.round(player.minutes ?? 0).toLocaleString()} minutes</span>
          </div>
          <MetricValue label="Similarity" value={player.similarity} metricKey="similarity" />
          <MetricValue label="Feature coverage" value={player.coverage} metricKey="coverage" />
          <div className="evidence-cell">
            <span>Most similar on</span>
            <p>{player.most_similar_on.length ? player.most_similar_on.map(metricLabel).join(', ') : 'Not returned'}</p>
          </div>
          <div className="evidence-cell">
            <span>Largest differences</span>
            <p>{player.biggest_differences.length ? player.biggest_differences.map(metricLabel).join(', ') : 'Not returned'}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

function TargetPanel({
  teams,
  teamsError,
  request,
  setRequest,
  resource,
}: {
  teams: { team_id: number; team: string }[]
  teamsError: string | null
  request: TargetRequest | null
  setRequest: (value: TargetRequest | null) => void
  resource: ReturnType<typeof useApiResource<Awaited<ReturnType<typeof getRoleCandidates>> | WeaknessCandidateResponse | null>>
}) {
  const [targetKind, setTargetKind] = useState<'role' | 'weakness'>('role')
  const [teamId, setTeamId] = useState('')
  const [role, setRole] = useState<PlayerRole>('CM')
  const [metric, setMetric] = useState(weaknessMetrics[0])
  const [minMinutes, setMinMinutes] = useState(900)
  const [limit, setLimit] = useState(25)

  function submit() {
    if (!teamId) return
    if (targetKind === 'role') {
      setRequest({ kind: 'role', teamId: Number(teamId), role, minMinutes, limit })
    } else {
      setRequest({ kind: 'weakness', teamId: Number(teamId), metric, minMinutes, limit })
    }
  }

  return (
    <Panel title="Candidate rankings" description="Rank outside players by an existing role or team-metric mapping">
      <div className="workspace-form target-form">
        <label className="field-label">
          Ranking method
          <select value={targetKind} onChange={(event) => setTargetKind(event.target.value as 'role' | 'weakness')}>
            <option value="role">Role-based candidates</option>
            <option value="weakness">Team-statistic targets</option>
          </select>
        </label>
        <label className="field-label">
          Club
          <select value={teamId} onChange={(event) => setTeamId(event.target.value)}>
            <option value="">Choose a club</option>
            {teams.map((team) => <option value={team.team_id} key={team.team_id}>{team.team}</option>)}
          </select>
        </label>
        {targetKind === 'role' ? (
          <label className="field-label">
            Player role
            <select value={role} onChange={(event) => setRole(event.target.value as PlayerRole)}>
              {roleOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </label>
        ) : (
          <label className="field-label">
            Team statistic
            <select value={metric} onChange={(event) => setMetric(event.target.value)}>
              {weaknessMetrics.map((item) => <option value={item} key={item}>{metricLabel(item)}</option>)}
            </select>
          </label>
        )}
        <label className="field-label">
          Minimum minutes
          <input type="number" min="0" step="100" value={minMinutes} onChange={(event) => setMinMinutes(Number(event.target.value))} />
        </label>
        <label className="field-label">
          Result limit
          <select value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
            {[10, 25, 50, 100].map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      {teamsError && <p className="field-hint field-error">Clubs could not be loaded: {teamsError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-primary" disabled={!teamId} onClick={submit}>
          Rank candidates
        </button>
      </div>
      {resource.status === 'loading' && <LoadingState label="Ranking candidates" />}
      {resource.status === 'error' && <ErrorState message={resource.error} />}
      {resource.status === 'success' && resource.data && (
        <CandidateResults data={resource.data} request={request} />
      )}
      {!request && (
        <p className="panel-disclaimer">
          Rankings describe metric fit within the selected analysis; they are not predictions or transfer recommendations.
        </p>
      )}
    </Panel>
  )
}

function CandidateResults({
  data,
  request,
}: {
  data: Awaited<ReturnType<typeof getRoleCandidates>> | WeaknessCandidateResponse
  request: TargetRequest | null
}) {
  const items = data.items as ScoutingCandidate[]
  const roleBased = request?.kind === 'role'
  const scoreLabel = roleBased ? 'Role rating' : 'Mapped metric fit'
  const weakest = 'weakest_starter_rating' in data ? data.weakest_starter_rating : null

  return (
    <>
      {roleBased && (
        <p className="panel-disclaimer">
          Lowest-rated starter in the selected role: {weakest === null ? 'not available' : `${Math.round(weakest)} / 100`}.
          A positive candidate difference is a rating comparison, not a transfer outcome.
        </p>
      )}
      {!roleBased && (
        <p className="panel-disclaimer">
          Candidates match the backend’s mapped player metrics for this team statistic. This is not a causal claim.
        </p>
      )}
      {items.length === 0 ? (
        <EmptyState title="No candidates meet these filters" description="Try lowering the minimum minutes threshold." />
      ) : (
        <div className="candidate-list">
          <div className="candidate-list-heading">
            <span>{items.length} candidates</span>
            <span>{scoreLabel} · backend order</span>
          </div>
          {items.map((candidate, index) => (
            <article className="candidate-row" key={candidate.player_id}>
              <span className="candidate-rank">{String(index + 1).padStart(2, '0')}</span>
              <div className="candidate-identity">
                <Link to={`/players/${candidate.player_id}`} className="candidate-name">
                  {candidate.nickname || candidate.player_name}
                </Link>
                <span>{candidate.team ?? 'Club unavailable'} · {roleLabel(candidate.role)} · {Math.round(candidate.minutes ?? 0).toLocaleString()} min</span>
              </div>
              <MetricValue label={scoreLabel} value={candidate.score} metricKey="score" />
              {roleBased && (
                <MetricValue
                  label="Difference vs starter"
                  value={candidate.vs_weakest ?? null}
                  metricKey="vs_weakest"
                />
              )}
              <div className="evidence-cell evidence-wide">
                <span>Metric evidence</span>
                <p>{candidate.why?.length ? candidate.why.map(metricLabel).join(', ') : 'No metric evidence returned'}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

function StylesPanel({
  resource,
}: {
  resource: ReturnType<typeof useApiResource<{ items: TeamStyle[] }>>
}) {
  if (resource.status === 'loading' || resource.status === 'idle') {
    return <LoadingState label="Loading team-style analysis" />
  }
  if (resource.status === 'error') return <ErrorState message={resource.error} />
  if (resource.data.items.length === 0) {
    return <EmptyState title="No style records" description="The team-style endpoint returned no records." />
  }

  const counts = resource.data.items.reduce<Record<string, number>>((result, style) => {
    if (style.cluster_label) result[style.cluster_label] = (result[style.cluster_label] ?? 0) + 1
    return result
  }, {})

  return (
    <Panel title="Team styles" description="Existing descriptive model classifications and nearest-team relationships">
      <div className="style-summary">
        {Object.entries(counts).map(([label, count]) => (
          <div className="style-summary-row" key={label}>
            <span>{label}</span>
            <strong>{count} {count === 1 ? 'team' : 'teams'}</strong>
          </div>
        ))}
      </div>
      <div className="table-scroll">
        <table className="data-table team-style-table">
          <thead>
            <tr>
              <th scope="col">Team</th>
              <th scope="col">Style classification</th>
              <th scope="col">Nearest teams</th>
              <th scope="col">Centroid distance</th>
            </tr>
          </thead>
          <tbody>
            {resource.data.items.map((style) => (
              <tr key={style.team}>
                <td>{style.team_id ? <Link className="table-link" to={`/teams/${style.team_id}`}>{style.team}</Link> : style.team}</td>
                <td>{style.cluster_label ?? 'Not classified'}</td>
                <td>{style.nearest_teams ?? '—'}</td>
                <td>{formatMetric(style.centroid_distance, 'centroid_distance')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="page-footnote">
        Cluster membership and nearest-team relationships summarize style features; they do not measure quality or rank.
      </p>
    </Panel>
  )
}

function ReportPanel({
  teams,
  teamsError,
  selectedTeamId,
  setSelectedTeamId,
  requestId,
  setRequestId,
  resource,
}: {
  teams: { team_id: number; team: string }[]
  teamsError: string | null
  selectedTeamId: string
  setSelectedTeamId: (value: string) => void
  requestId: number | null
  setRequestId: (value: number | null) => void
  resource: ReturnType<typeof useApiResource<Awaited<ReturnType<typeof getTeamReport>>>>
}) {
  return (
    <Panel title="Club scouting report" description="Read the existing role, squad-depth, and team-metric analysis">
      <div className="report-controls">
        <label className="field-label">
          Club
          <select value={selectedTeamId} onChange={(event) => setSelectedTeamId(event.target.value)}>
            <option value="">Choose a club</option>
            {teams.map((team) => <option value={team.team_id} key={team.team_id}>{team.team}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="button button-primary"
          disabled={!selectedTeamId}
          onClick={() => setRequestId(Number(selectedTeamId))}
        >
          Generate existing report
        </button>
      </div>
      {teamsError && <p className="field-hint field-error">Clubs could not be loaded: {teamsError}</p>}
      {resource.status === 'loading' && <LoadingState label="Loading club report" />}
      {resource.status === 'error' && <ErrorState message={resource.error} />}
      {resource.status === 'success' && (
        <article className="report-document">
          <h2>{resource.data.team} · 2015/16</h2>
          <ReportMarkdown content={resource.data.report_markdown} />
        </article>
      )}
      {!requestId && (
        <p className="panel-disclaimer">This displays the backend report as returned; no new narrative or scouting judgement is generated in the frontend.</p>
      )}
    </Panel>
  )
}

function ReportMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/)
  const blocks: { type: 'heading' | 'paragraph' | 'list' | 'table'; lines: string[]; level?: number }[] = []
  for (let index = 0; index < lines.length;) {
    const line = lines[index].trim()
    if (!line) {
      index += 1
      continue
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', lines: [heading[2]], level: heading[1].length })
      index += 1
      continue
    }
    if (line.startsWith('|')) {
      const tableLines: string[] = []
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        tableLines.push(lines[index].trim())
        index += 1
      }
      blocks.push({ type: 'table', lines: tableLines })
      continue
    }
    if (line.startsWith('- ')) {
      const listLines: string[] = []
      while (index < lines.length && lines[index].trim().startsWith('- ')) {
        listLines.push(lines[index].trim().slice(2))
        index += 1
      }
      blocks.push({ type: 'list', lines: listLines })
      continue
    }
    const paragraph: string[] = [line]
    index += 1
    while (index < lines.length && lines[index].trim() && !/^(#{1,4})\s+/.test(lines[index].trim()) && !lines[index].trim().startsWith('|') && !lines[index].trim().startsWith('- ')) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push({ type: 'paragraph', lines: paragraph })
  }

  return (
    <div className="report-markdown">
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          const Heading = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4'
          return <Heading key={index}>{inlineMarkdown(block.lines[0])}</Heading>
        }
        if (block.type === 'paragraph') {
          return <p key={index}>{inlineMarkdown(block.lines.join(' '))}</p>
        }
        if (block.type === 'list') {
          return <ul key={index}>{block.lines.map((line, lineIndex) => <li key={lineIndex}>{inlineMarkdown(line)}</li>)}</ul>
        }
        const rows = block.lines.map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
        const tableRows = rows.filter((row) => !row.every((cell) => /^:?-{2,}:?$/.test(cell)))
        return (
          <div className="table-scroll report-table-scroll" key={index}>
            <table className="data-table report-table">
              <thead><tr>{tableRows[0]?.map((cell, cellIndex) => <th scope="col" key={cellIndex}>{inlineMarkdown(cell)}</th>)}</tr></thead>
              <tbody>
                {tableRows.slice(1).map((row, rowIndex) => (
                  <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{inlineMarkdown(cell)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}

function inlineMarkdown(text: string) {
  const pieces = text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).filter(Boolean)
  return pieces.map((piece, index) => {
    if (piece.startsWith('**') && piece.endsWith('**')) {
      return <strong key={index}>{piece.slice(2, -2)}</strong>
    }
    if (piece.startsWith('_') && piece.endsWith('_')) {
      return <em key={index}>{piece.slice(1, -1)}</em>
    }
    return piece
  })
}
