'use client'

import * as React from 'react'

import {
  DEFAULT_CURRENCY,
  type CurrencyConfig,
} from '@/components/dashboard/format'

// ─── Types ───────────────────────────────────────────────────────────────────

interface SettingsResp {
  settings: Record<string, string>
}

interface CurrencyContextValue {
  currency: CurrencyConfig
  loading: boolean
  error: string | null
  // Imperative refetch — useful after the admin saves new currency settings
  // so all open tabs reflect the change without a full reload.
  refetch: () => void
}

const CurrencyContext = React.createContext<CurrencyContextValue | null>(null)

// Read currency.* settings from the API response, filling in defaults for
// any missing/invalid values.
function deriveCurrency(settings: Record<string, string>): CurrencyConfig {
  const symbol = settings['currency.symbol'] || DEFAULT_CURRENCY.symbol
  const locale = settings['currency.locale'] || DEFAULT_CURRENCY.locale
  const rawPosition = settings['currency.position']
  const position: 'before' | 'after' =
    rawPosition === 'before' || rawPosition === 'after'
      ? rawPosition
      : DEFAULT_CURRENCY.position
  return { symbol, locale, position }
}

// ─── Provider ────────────────────────────────────────────────────────────────

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrency] = React.useState<CurrencyConfig>(DEFAULT_CURRENCY)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [nonce, setNonce] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch('/api/settings')
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as SettingsResp & {
          error?: string
        }
        if (!res.ok) {
          throw new Error(json.error || `Failed (${res.status})`)
        }
        return json
      })
      .then((data) => {
        if (cancelled) return
        setCurrency(deriveCurrency(data.settings ?? {}))
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        // Don't hard-fail — keep the UGX defaults so the dashboard still renders.
        setError(err instanceof Error ? err.message : String(err))
        setCurrency(DEFAULT_CURRENCY)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [nonce])

  const refetch = React.useCallback(() => setNonce((n) => n + 1), [])

  const value = React.useMemo(
    () => ({ currency, loading, error, refetch }),
    [currency, loading, error, refetch],
  )

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  )
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useCurrency(): CurrencyContextValue {
  const ctx = React.useContext(CurrencyContext)
  if (!ctx) {
    // Defensive fallback: if a component ends up outside the provider (e.g.
    // a portal route rendered before layout wraps it), fall back to UGX
    // defaults rather than throwing — currency formatting is a presentation
    // concern, not worth crashing the page over.
    return {
      currency: DEFAULT_CURRENCY,
      loading: false,
      error: null,
      refetch: () => {},
    }
  }
  return ctx
}
