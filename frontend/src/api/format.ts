import type { ApiValue, PlayerRole } from './types'

export const roleOptions: { value: PlayerRole; label: string }[] = [
  { value: 'CB', label: 'Centre-back' },
  { value: 'FB', label: 'Full-back / wing-back' },
  { value: 'CM', label: 'Central midfielder' },
  { value: 'AM_W', label: 'Attacking midfielder / winger' },
  { value: 'ST', label: 'Striker' },
]

export const playerMetricGroups = [
  {
    label: 'Progression',
    keys: ['pass_attempts_p90', 'pass_completion_pct', 'prog_passes_p90', 'prog_carries_p90'],
  },
  {
    label: 'Chance creation',
    keys: ['key_passes_p90', 'xg_assisted_p90', 'final_third_entries_p90', 'box_entries_p90'],
  },
  {
    label: 'Scoring',
    keys: ['shots_p90', 'npxg_p90', 'box_shot_share', 'npxg_per_shot'],
  },
  {
    label: 'Defensive work',
    keys: ['padj_pressures_p90', 'padj_tackles_p90', 'padj_interceptions_p90', 'recoveries_p90'],
  },
]

const metricLabels: Record<string, string> = {
  pass_attempts_p90: 'Pass attempts / 90',
  pass_completion_pct: 'Pass completion',
  forward_pass_share: 'Forward pass share',
  long_pass_share: 'Long pass share',
  turnovers_p90: 'Turnovers / 90',
  prog_passes_p90: 'Progressive passes / 90',
  prog_carries_p90: 'Progressive carries / 90',
  final_third_entries_p90: 'Final-third entries / 90',
  box_entries_p90: 'Box entries / 90',
  key_passes_p90: 'Key passes / 90',
  xg_assisted_p90: 'xG assisted / 90',
  crosses_box_p90: 'Crosses into the box / 90',
  through_balls_p90: 'Through balls / 90',
  shots_p90: 'Shots / 90',
  npxg_p90: 'Non-penalty xG / 90',
  box_shot_share: 'Shots from inside the box',
  npxg_per_shot: 'Non-penalty xG per shot',
  padj_pressures_p90: 'Possession-adjusted pressures / 90',
  padj_tackles_p90: 'Possession-adjusted tackles / 90',
  padj_interceptions_p90: 'Possession-adjusted interceptions / 90',
  blocks_p90: 'Blocks / 90',
  recoveries_p90: 'Recoveries / 90',
  def_action_height: 'Defensive action height',
  dribble_success_pct: 'Successful dribbles',
  aerial_involvement_p90: 'Aerial involvement / 90',
  aerial_win_pct: 'Aerials won',
  touches_att_third_share: 'Attacking-third touch share',
  receptions_final_third_p90: 'Final-third receptions / 90',
  pressured_actions_share: 'Actions under pressure',
  zone14_receptions_p90: 'Zone 14 receptions / 90',
  zone14_entries_p90: 'Zone 14 entries / 90',
  halfspace_touch_share: 'Half-space touch share',
  wide_touch_share: 'Wide touch share',
  np_goals_minus_npxg: 'Non-penalty goals minus xG',
  possession_share_mean: 'Possession share',
  pass_completion_mean: 'Pass completion',
  ppda_mean: 'Passes allowed per defensive action',
  matches: 'Matches',
  score: 'Role / profile fit',
  rating: 'Role rating',
  vs_weakest: 'Difference vs weakest starter',
  coverage: 'Feature coverage',
  similarity: 'Similarity score',
}

const percentageMetrics = new Set([
  'pass_completion_pct',
  'forward_pass_share',
  'long_pass_share',
  'box_shot_share',
  'npxg_per_shot',
  'dribble_success_pct',
  'aerial_win_pct',
  'touches_att_third_share',
  'pressured_actions_share',
  'halfspace_touch_share',
  'wide_touch_share',
  'possession_share_mean',
  'pass_completion_mean',
  'possession_share',
  'pass_completion',
  'field_tilt',
  'field_tilt_mean',
  'similarity',
  'coverage',
])

export function metricLabel(key: string): string {
  if (key.startsWith('pct_')) {
    return `${metricLabel(key.slice(4))} percentile`
  }
  return metricLabels[key] ?? key.replaceAll('_', ' ')
}

export function numericValue(record: Record<string, ApiValue>, key: string): number | null {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function formatMetric(value: number | null, key: string): string {
  if (value === null) return '—'
  if (key.startsWith('pct_')) return `${Math.round(value * 100)}`
  if (percentageMetrics.has(key)) return `${(value * 100).toFixed(1)}%`
  if (key === 'minutes') return `${Math.round(value).toLocaleString()} min`
  if (key === 'matches' || key === 'matches_played') return Math.round(value).toLocaleString()
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(value)
}

export function formatDate(value: string | null): string {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date)
}

export function roleLabel(role: string | null | undefined): string {
  return roleOptions.find((option) => option.value === role)?.label ?? role ?? 'Role unavailable'
}

/** Colour group for a role, following the analysis convention
 *  (defence blue, midfield green, attacking midfield purple, striker red). */
export function roleGroupClass(role: string | null | undefined): string {
  switch (role) {
    case 'CB':
    case 'FB':
      return 'role-def'
    case 'AM_W':
      return 'role-amw'
    case 'ST':
      return 'role-st'
    case 'CM':
      return 'role-mid'
    default:
      return 'role-mid'
  }
}

/** Colour group for a team-style cluster label, keyed on its defining trait. */
export function styleClusterClass(label: string | null | undefined): string {
  const text = (label ?? '').toLowerCase()
  if (text.includes('possession')) return 'style-possession'
  if (text.includes('direct')) return 'style-direct'
  if (text.includes('deep')) return 'style-deep'
  if (text.includes('press')) return 'style-pressing'
  return 'style-other'
}
