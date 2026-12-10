import { apiClient } from './client'
import type { OverviewStats } from './types'

export async function getOverview(): Promise<OverviewStats> {
  const { data } = await apiClient.get<OverviewStats>('/overview')
  return data
}
