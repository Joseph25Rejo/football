import { useEffect, useRef, useState } from 'react'
import { getApiErrorMessage } from '../api/client'

export type ResourceState<T> =
  | { status: 'idle'; data: null; error: null }
  | { status: 'loading'; data: null; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: null; error: string }

export function useApiResource<T>(
  key: string | null,
  request: () => Promise<T>,
): ResourceState<T> {
  const requestRef = useRef(request)
  const [result, setResult] = useState<{
    key: string
    state: Exclude<ResourceState<T>, { status: 'idle' } | { status: 'loading' }>
  } | null>(null)

  const state: ResourceState<T> = key
    ? result?.key === key
      ? result.state
      : { status: 'loading', data: null, error: null }
    : { status: 'idle', data: null, error: null }

  useEffect(() => {
    requestRef.current = request
  }, [request])

  useEffect(() => {
    let active = true
    if (!key) return
    requestRef.current().then(
      (data) => {
        if (active) setResult({ key, state: { status: 'success', data, error: null } })
      },
      (error: unknown) => {
        if (active) {
          setResult({
            key,
            state: {
              status: 'error',
              data: null,
              error: getApiErrorMessage(error),
            },
          })
        }
      },
    )
    return () => {
      active = false
    }
  }, [key])

  return state
}
