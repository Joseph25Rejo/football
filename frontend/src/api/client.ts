import axios from 'axios'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 20_000,
})

export interface ApiErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorEnvelope>(error)) {
    if (error.response?.data?.error?.message) {
      return error.response.data.error.message
    }
    if (error.code === 'ECONNABORTED') {
      return 'The request timed out. Check that the API is available and try again.'
    }
    if (!error.response) {
      return 'The scouting API could not be reached. Check that it is running and try again.'
    }
    return `The API request failed with status ${error.response.status}.`
  }
  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}
