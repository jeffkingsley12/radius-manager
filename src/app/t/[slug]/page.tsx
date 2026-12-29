'use client'

import * as React from 'react'
import {
  Loader2,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Wifi,
} from 'lucide-react'
import { toast } from 'sonner'

import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useApi } from '@/components/dashboard/use-api'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Tenant {
  id: string
  slug: string
  name: string
  status: string
}

interface TenantResp {
  tenants: Tenant[]
}

// ─── Page (route: /t/[slug]) ─────────────────────────────────────────────────

export default function TenantEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = React.use(params)

  // Verify tenant exists
  const { data, loading, error } = useApi<TenantResp>('/api/tenants', [])
  const tenants = data?.tenants ?? []
  const tenant = tenants.find((t) => t.slug === slug)

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !tenant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <Wifi className="size-12 text-muted-foreground mb-4" />
        <h1 className="text-xl font-bold mb-2">ISP Not Found</h1>
        <p className="text-sm text-muted-foreground text-center max-w-sm">
          The ISP &ldquo;{slug}&rdquo; doesn&apos;t exist. Check the URL or
          contact your provider for the correct link.
        </p>
        <a href="/" className="mt-4 text-sm text-emerald-600 dark:text-emerald-400 hover:underline">
          Go to homepage
        </a>
      </div>
    )
  }

  if (tenant.status !== 'active') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <ShieldCheck className="size-12 text-amber-500 mb-4" />
        <h1 className="text-xl font-bold mb-2">{tenant.name}</h1>
        <p className="text-sm text-muted-foreground text-center">
          This ISP is currently unavailable. Please try again later.
        </p>
      </div>
    )
  }

  return <TenantLoginPortal tenant={tenant} />
}

// ─── Tenant Login Portal (staff + client, isolated) ──────────────────────────

function TenantLoginPortal({ tenant }: { tenant: Tenant }) {
  // Staff state
  const [role, setRole] = React.useState<'operator' | 'agent'>('operator')
  const [mode, setMode] = React.useState<'login' | 'signup'>('login')
  const [email, setEmail] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [signupName, setSignupName] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleStaffSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (role === 'operator') {
        const res = await fetch('/api/tenant-auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, tenantSlug: tenant.slug }),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.error || 'Login failed'); return }
        if (data.token) {
          window.localStorage.setItem('hotspot-billing:tenant-session', data.token)
        }
        toast.success('Welcome! Redirecting...')
        window.location.href = `/?portal=${encodeURIComponent(tenant.slug)}`
      } else {
        if (mode === 'login') {
          const res = await fetch('/api/agent-auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tenantSlug: tenant.slug, phone, password }),
          })
          const data = await res.json()
          if (!res.ok) { setError(data.error || 'Login failed'); return }
          toast.success(`Welcome, ${data.agent.name}!`)
          window.location.href = `/?agent=${encodeURIComponent(tenant.slug)}`
        } else {
          const res = await fetch('/api/agent-auth/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tenantSlug: tenant.slug, name: signupName, phone, password }),
          })
          const data = await res.json()
          if (!res.ok) { setError(data.error || 'Signup failed'); return }
          toast.success(data.message || 'Account created!')
          window.location.href = `/?agent=${encodeURIComponent(tenant.slug)}`
        }
      }
    } catch {
      setError('Network error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="container mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white flex size-9 items-center justify-center rounded-lg">
              <Wifi className="size-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold">{tenant.name}</h1>
              <p className="text-xs text-muted-foreground">Sign in to your portal</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
          {/* ─── Staff Sign In ─── */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LogIn className="size-5 text-emerald-600 dark:text-emerald-400" />
                Staff Sign In
              </CardTitle>
              <CardDescription>Operators and agents — sign in below.</CardDescription>
            </CardHeader>
            <CardContent>
              {error ? (
                <div className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                  {error}
                </div>
              ) : null}

              <form className="flex flex-col gap-3" onSubmit={handleStaffSubmit}>
                {/* Role toggle */}
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setRole('operator'); setMode('login'); setError(null) }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${role === 'operator' ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:text-foreground border'}`}>
                    <UserCog className="size-3.5" /> Operator
                  </button>
                  <button type="button" onClick={() => { setRole('agent'); setError(null) }}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${role === 'agent' ? 'bg-amber-500 text-white' : 'text-muted-foreground hover:text-foreground border'}`}>
                    <Wallet className="size-3.5" /> Agent
                  </button>
                </div>

                {/* Agent login/signup toggle */}
                {role === 'agent' ? (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setMode('login'); setError(null) }}
                      className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${mode === 'login' ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>
                      Sign in
                    </button>
                    <button type="button" onClick={() => { setMode('signup'); setError(null) }}
                      className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${mode === 'signup' ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>
                      <UserPlus className="inline size-3 mr-0.5" /> Sign up
                    </button>
                  </div>
                ) : null}

                {/* Fields */}
                {role === 'operator' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="staff-email"><span className="flex items-center gap-1"><Mail className="size-3" />Email</span></Label>
                    <Input id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="operator@example.com" autoFocus />
                  </div>
                ) : mode === 'signup' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name"><span className="flex items-center gap-1"><UserPlus className="size-3" />Full name / Business</span></Label>
                    <Input id="signup-name" value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="e.g. Kamwokya Kiosk" autoFocus />
                  </div>
                ) : null}

                {role === 'agent' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="staff-phone"><span className="flex items-center gap-1"><Phone className="size-3" />Phone number</span></Label>
                    <Input id="staff-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0701234567" className="font-mono" />
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="staff-password">Password</Label>
                  <Input id="staff-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                </div>

                <Button type="submit" disabled={submitting}
                  className={role === 'operator' ? 'bg-emerald-600 text-white hover:bg-emerald-600/90' : 'bg-amber-500 text-white hover:bg-amber-500/90'}>
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  {role === 'operator' ? 'Sign In as Operator' : mode === 'login' ? 'Sign In as Agent' : 'Create Agent Account'}
                </Button>
              </form>

              {role === 'agent' && mode === 'signup' ? (
                <p className="mt-3 text-xs text-amber-600 dark:text-amber-400 text-center">
                  New agents are pending approval — the operator must activate your account.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* ─── Client Access (separate) ─── */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="size-5 text-sky-600 dark:text-sky-400" />
                Client Access
              </CardTitle>
              <CardDescription>Have a voucher? View your active vouchers and usage.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md bg-sky-500/5 border border-sky-500/20 p-3 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Clients sign in with their <strong>phone number</strong> and
                  <strong> voucher code</strong>. You&apos;ll be redirected to
                  the client portal.
                </p>
                <Button asChild className="w-full gap-1.5 bg-sky-600 text-white hover:bg-sky-600/90">
                  <a href={`/?client=${encodeURIComponent(tenant.slug)}`}>
                    <Users className="size-4" />
                    Go to Client Portal
                  </a>
                </Button>
              </div>
              <div className="mt-3 text-center">
                <span className="text-xs text-muted-foreground">Need a voucher? Contact an agent or operator.</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer className="mt-auto border-t bg-background">
        <div className="container mx-auto flex max-w-5xl px-4 py-4 text-xs sm:px-6 lg:px-8">
          <span className="text-muted-foreground">{tenant.name} · Hotspot Billing System</span>
        </div>
      </footer>
    </div>
  )
}
