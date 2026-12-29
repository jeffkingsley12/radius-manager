'use client'

import * as React from 'react'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PortalSession {
  type: 'tenant' | 'client'
  token: string
  // tenant session fields
  user?: { email: string; name?: string | null; role?: string }
  // client session fields
  phone?: string
  tenant: { slug: string; name: string }
}

interface TenantLoginResp {
  token: string
  user: { email: string; name?: string | null; role?: string }
  tenant: { slug: string; name: string }
}

interface ClientLoginResp {
  token: string
  tenant: { slug: string; name: string }
  phone: string
}

interface TenantMeResp {
  user: { email: string; name?: string | null; role?: string }
  tenant: { slug: string; name: string }
}

interface ClientMeResp {
  phone: string
  tenant: { slug: string; name: string }
}

export interface PortalAuthResult {
  session: PortalSession | null
  loading: boolean
  login: (credentials: Record<string, string>) => Promise<void>
  logout: () => Promise<void>
  error: string | null
}

// ─── Storage helpers ─────────────────────────────────────────────────────────

function storageKey(type: 'tenant' | 'client'): string {
  return `hotspot-billing:${type}-session`
}

function readToken(type: 'tenant' | 'client'): string | null {
  try {
    return window.localStorage.getItem(storageKey(type))
  } catch {
    return null
  }
}

function writeToken(type: 'tenant' | 'client', token: string): void {
  try {
    window.localStorage.setItem(storageKey(type), token)
  } catch {
    // ignore (private mode / disabled storage)
  }
}

function clearToken(type: 'tenant' | 'client'): void {
  try {
    window.localStorage.removeItem(storageKey(type))
  } catch {
    // ignore
  }
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function usePortalAuth(
  type: 'tenant' | 'client',
  slug: string,
): PortalAuthResult {
  const [session, setSession] = React.useState<PortalSession | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  // On mount (and when slug/type change), look for a stored token and validate
  // it against the /me endpoint. If it's missing or invalid, clear it.
  React.useEffect(() => {
    let cancelled = false
    const token = readToken(type)
    if (!token) {
      setLoading(false)
      setSession(null)
      return
    }
    const meUrl =
      type === 'tenant' ? '/api/tenant-auth/me' : '/api/client-auth/me'

    setLoading(true)
    fetch(meUrl, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('session-expired')
        return (await res.json()) as TenantMeResp | ClientMeResp
      })
      .then((data) => {
        if (cancelled) return
        // Validate that the session's tenant slug matches the URL slug. If a
        // user navigates from /?portal=foo to /?portal=bar with a foo token
        // still in storage, we treat the session as invalid for bar.
        if (data.tenant.slug !== slug) {
          clearToken(type)
          setSession(null)
          return
        }
        if (type === 'tenant') {
          const d = data as TenantMeResp
          setSession({
            type: 'tenant',
            token,
            user: d.user,
            tenant: d.tenant,
          })
        } else {
          const d = data as ClientMeResp
          setSession({
            type: 'client',
            token,
            phone: d.phone,
            tenant: d.tenant,
          })
        }
      })
      .catch(() => {
        if (cancelled) return
        clearToken(type)
        setSession(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [type, slug])

  const login = React.useCallback(
    async (credentials: Record<string, string>) => {
      setError(null)
      const loginUrl =
        type === 'tenant'
          ? '/api/tenant-auth/login'
          : '/api/client-auth/login'
      const body: Record<string, string> = { tenantSlug: slug, ...credentials }
      const res = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        token?: string
        user?: TenantLoginResp['user']
        tenant?: { slug: string; name: string }
        phone?: string
        error?: string
      }
      if (!res.ok || !json.token || !json.tenant) {
        const msg =
          json.error ??
          (type === 'tenant'
            ? 'Invalid email or password'
            : 'No voucher found for this phone number and code')
        setError(msg)
        throw new Error(msg)
      }
      writeToken(type, json.token)
      if (type === 'tenant') {
        const t = json as TenantLoginResp
        setSession({
          type: 'tenant',
          token: t.token,
          user: t.user,
          tenant: t.tenant,
        })
      } else {
        const c = json as ClientLoginResp
        setSession({
          type: 'client',
          token: c.token,
          phone: c.phone,
          tenant: c.tenant,
        })
      }
    },
    [type, slug],
  )

  const logout = React.useCallback(async () => {
    const logoutUrl =
      type === 'tenant'
        ? '/api/tenant-auth/logout'
        : '/api/client-auth/logout'
    // Fire and forget — tokens are stateless, the server returns {ok:true} but
    // the real cleanup is on the client (clear localStorage + session state).
    try {
      await fetch(logoutUrl, { method: 'POST' })
    } catch {
      // network error doesn't matter; we still clear locally
    }
    clearToken(type)
    setSession(null)
  }, [type])

  return { session, loading, login, logout, error }
}

// ─── Authenticated fetch helper (for child components) ───────────────────────

export async function authedFetch(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  })
}
