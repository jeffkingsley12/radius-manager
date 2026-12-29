'use client'

import * as React from 'react'

// Minimal fetch hook for the dashboard. Refetches whenever any value in
// `deps` changes (e.g. tenant slug), and exposes an imperative `refetch`
// for post-mutation refreshes.
export function useApi<T>(
  url: string | null,
  deps: ReadonlyArray<unknown> = [],
): {
  data: T | null
  loading: boolean
  error: string | null
  refetch: () => void
} {
  const [data, setData] = React.useState<T | null>(null)
  const [loading, setLoading] = React.useState<boolean>(!!url)
  const [error, setError] = React.useState<string | null>(null)
  const [nonce, setNonce] = React.useState(0)

  React.useEffect(() => {
    if (!url) {
      setData(null)
      setLoading(false)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(url)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(
            (json && (json.error || json.message)) ||
              `Request failed (${res.status})`,
          )
        }
        return json as T
      })
      .then((json) => {
        if (cancelled) return
        setData(json)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [url, nonce, ...deps])

  const refetch = React.useCallback(() => setNonce((n) => n + 1), [])
  return { data, loading, error, refetch }
}
