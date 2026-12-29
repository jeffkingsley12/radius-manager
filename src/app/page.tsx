'use client'

import * as React from 'react'
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  BarChart2,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Phone,
  Receipt,
  Settings as SettingsIcon,
  ShieldCheck,
  Ticket,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Wifi,
} from 'lucide-react'
import { toast } from 'sonner'

import { ThemeToggle } from '@/components/theme-toggle'
import { TenantSwitcher } from '@/components/dashboard/tenant-switcher'
import { OverviewTab } from '@/components/dashboard/overview-tab'
import { PlansTab } from '@/components/dashboard/plans-tab'
import { VouchersTab } from '@/components/dashboard/vouchers-tab'
import { OrdersTab } from '@/components/dashboard/orders-tab'
import { PaymentsTab } from '@/components/dashboard/payments-tab'
import { ReportsTab } from '@/components/dashboard/reports-tab'
import { TenantsTab } from '@/components/dashboard/tenants-tab'
import { OperatorsSection } from '@/components/dashboard/operators-section'
import { SettingsTab } from '@/components/dashboard/settings-tab'
import { useApi } from '@/components/dashboard/use-api'
import type { Tenant } from '@/components/dashboard/format'
import { Badge } from '@/components/ui/badge'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { TenantPortal } from '@/components/portal/tenant-portal'
import { ClientPortal } from '@/components/portal/client-portal'
import { AgentPortal } from '@/components/portal/agent-portal'

const TENANT_STORAGE_KEY = 'hotspot-billing:tenant-slug'

type View =
  | { kind: 'staff-login' }
  | { kind: 'tenant-portal'; slug: string }
  | { kind: 'client-portal'; slug: string }
  | { kind: 'agent-portal'; slug: string }

export default function Home() {
  const [view, setView] = React.useState<View>({ kind: 'staff-login' })

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const portalSlug = params.get('portal')
    const clientSlug = params.get('client')
    const agentSlug = params.get('agent')
    if (portalSlug) {
      setView({ kind: 'tenant-portal', slug: portalSlug })
    } else if (clientSlug) {
      setView({ kind: 'client-portal', slug: clientSlug })
    } else if (agentSlug) {
      setView({ kind: 'agent-portal', slug: agentSlug })
    } else {
      setView({ kind: 'staff-login' })
    }
  }, [])

  if (view.kind === 'tenant-portal') {
    return (
      <TenantPortal
        slug={view.slug}
        onLoggedOut={() => {}}
      />
    )
  }

  if (view.kind === 'client-portal') {
    return <ClientPortal slug={view.slug} onLoggedOut={() => {}} />
  }

  if (view.kind === 'agent-portal') {
    return <AgentPortal slug={view.slug} onLoggedOut={() => {}} />
  }

  return <StaffLoginPage />
}

// ─── Staff Login Page (/) — no tenant selection, server identifies after auth ─

function StaffLoginPage() {
  const [role, setRole] = React.useState<'operator' | 'agent'>('operator')
  const [mode, setMode] = React.useState<'login' | 'signup'>('login')
  const [identifier, setIdentifier] = React.useState('') // email or phone
  const [password, setPassword] = React.useState('')
  const [signupName, setSignupName] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!identifier.trim() || !password.trim()) {
      setError('Enter your credentials')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      if (role === 'operator') {
        // Operator login: the API searches across all tenants to find the email
        const res = await fetch('/api/tenant-auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: identifier.trim(), password, tenantSlug: '_auto' }),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.error || 'Login failed'); return }
        if (data.token) {
          window.localStorage.setItem('hotspot-billing:tenant-session', data.token)
        }
        toast.success('Welcome! Redirecting...')
        window.location.href = `/?portal=${encodeURIComponent(data.tenantSlug || data.tenant?.slug || '')}`
      } else {
        // Agent login: phone + password — API searches across tenants
        if (mode === 'login') {
          const res = await fetch('/api/agent-auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: identifier.trim(), password, tenantSlug: '_auto' }),
          })
          const data = await res.json()
          if (!res.ok) { setError(data.error || 'Login failed'); return }
          toast.success(`Welcome, ${data.agent.name}!`)
          window.location.href = `/?agent=${encodeURIComponent(data.tenant?.slug || '')}`
        } else {
          // Agent signup — needs a tenant slug. For now, use the search resolver.
          setError('Agent signup requires knowing your ISP. Visit /t/<your-isp> to sign up.')
          return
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
              <h1 className="text-sm font-bold">Hotspot Billing System</h1>
              <p className="text-xs text-muted-foreground">Staff Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href="/client" className="text-xs text-muted-foreground hover:text-foreground">
              Customer login
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LogIn className="size-5 text-emerald-600 dark:text-emerald-400" />
              Staff Sign In
            </CardTitle>
            <CardDescription>
              Operators and agents — sign in with your credentials.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <div className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            ) : null}

            <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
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

              {/* Identifier field (email for operator, phone for agent) */}
              <div className="space-y-1.5">
                <Label htmlFor="staff-id">
                  <span className="flex items-center gap-1">
                    {role === 'operator' ? <><Mail className="size-3" />Email</> : <><Phone className="size-3" />Phone number</>}
                  </span>
                </Label>
                <Input
                  id="staff-id"
                  type={role === 'operator' ? 'email' : 'tel'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === 'operator' ? 'operator@example.com' : '0701234567'}
                  className="font-mono"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-password">Password</Label>
                <Input id="staff-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>

              <Button type="submit" disabled={submitting}
                className={role === 'operator' ? 'bg-emerald-600 text-white hover:bg-emerald-600/90' : 'bg-amber-500 text-white hover:bg-amber-500/90'}>
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
                Sign In as {role === 'operator' ? 'Operator' : 'Agent'}
              </Button>
            </form>

            <p className="mt-4 text-xs text-muted-foreground text-center">
              Agent signup? Visit <a href="/t/kampala-wifi" className="text-emerald-600 dark:text-emerald-400 hover:underline">your ISP page</a> to register.
            </p>
          </CardContent>
        </Card>
      </main>

      <footer className="mt-auto border-t bg-background">
        <div className="container mx-auto flex max-w-5xl px-4 py-4 text-xs sm:px-6 lg:px-8">
          <span className="text-muted-foreground">Hotspot Billing System · Multi-tenant · Per-tenant SQLite</span>
        </div>
      </footer>
    </div>
  )
}

// ─── Admin dashboard (the existing super-admin view) ─────────────────────────

export function AdminDashboard() {
  // Tenant list — needed for the switcher and to validate the persisted slug.
  const { data: tenantsData, loading: tenantsLoading } = useApi<{
    tenants: Tenant[]
  }>('/api/tenants', [])
  const tenants = tenantsData?.tenants ?? []

  // Selected tenant slug — persisted across reloads via localStorage.
  const [selectedSlug, setSelectedSlug] = React.useState<string>('')

  // On mount, hydrate from localStorage.
  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(TENANT_STORAGE_KEY)
      if (stored) setSelectedSlug(stored)
    } catch {
      // ignore (private mode / disabled storage)
    }
  }, [])

  // If the persisted slug no longer matches any tenant (e.g. was deleted),
  // clear it once the tenant list has loaded.
  React.useEffect(() => {
    if (tenantsLoading || tenants.length === 0) return
    if (selectedSlug && !tenants.some((t) => t.slug === selectedSlug)) {
      setSelectedSlug('')
    }
  }, [tenants, tenantsLoading, selectedSlug])

  // Persist on change.
  React.useEffect(() => {
    try {
      if (selectedSlug) {
        window.localStorage.setItem(TENANT_STORAGE_KEY, selectedSlug)
      } else {
        window.localStorage.removeItem(TENANT_STORAGE_KEY)
      }
    } catch {
      // ignore
    }
  }, [selectedSlug])

  const hasTenant = Boolean(
    selectedSlug && tenants.some((t) => t.slug === selectedSlug),
  )
  const selectedTenant = hasTenant ? selectedSlug : ''

  // Controlled tab state. On first load (no tenant) we land on the Tenants
  // tab — the only one that works without a tenant selected. When a tenant
  // gets selected we auto-switch to Overview; when it's cleared we go back
  // to Tenants. This avoids the old bug where Overview was the default-
  // selected tab but also disabled, so it looked active but did nothing.
  const [activeTab, setActiveTab] = React.useState<string>('tenants')
  const prevHadTenant = React.useRef(false)
  React.useEffect(() => {
    if (hasTenant && !prevHadTenant.current) {
      setActiveTab('overview')
    } else if (!hasTenant && prevHadTenant.current) {
      setActiveTab('tenants')
    }
    prevHadTenant.current = hasTenant
  }, [hasTenant])

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header
        tenants={tenants}
        tenantsLoading={tenantsLoading}
        value={selectedTenant}
        onChange={setSelectedSlug}
      />

      <main className="container mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {!hasTenant ? (
          <NoTenantSelected tenants={tenants} loading={tenantsLoading} />
        ) : null}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="bg-muted/60 flex h-auto w-full flex-wrap justify-start gap-1 rounded-lg p-1.5 sm:flex-nowrap">
            <TabsTrigger value="overview" disabled={!hasTenant} className="gap-1.5">
              <BarChart3 className="size-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="plans" disabled={!hasTenant} className="gap-1.5">
              <Layers className="size-4" />
              Plans
            </TabsTrigger>
            <TabsTrigger value="vouchers" disabled={!hasTenant} className="gap-1.5">
              <Ticket className="size-4" />
              Vouchers
            </TabsTrigger>
            <TabsTrigger value="orders" disabled={!hasTenant} className="gap-1.5">
              <Receipt className="size-4" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="payments" disabled={!hasTenant} className="gap-1.5">
              <CreditCard className="size-4" />
              Payments
            </TabsTrigger>
            <TabsTrigger value="reports" disabled={!hasTenant} className="gap-1.5">
              <BarChart2 className="size-4" />
              Reports
            </TabsTrigger>
            <TabsTrigger value="tenants" className="gap-1.5">
              <Building2 className="size-4" />
              Tenants
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1.5">
              <SettingsIcon className="size-4" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            {hasTenant ? (
              <OverviewTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="plans" className="mt-6">
            {hasTenant ? (
              <PlansTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="vouchers" className="mt-6">
            {hasTenant ? (
              <VouchersTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="orders" className="mt-6">
            {hasTenant ? (
              <OrdersTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="payments" className="mt-6">
            {hasTenant ? (
              <PaymentsTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="reports" className="mt-6">
            {hasTenant ? (
              <ReportsTab tenant={selectedTenant} />
            ) : (
              <DisabledHint />
            )}
          </TabsContent>
          <TabsContent value="tenants" className="mt-6">
            <div className="flex flex-col gap-6">
              <TenantLinksPanel tenants={tenants} loading={tenantsLoading} />
              <TenantsTab onTenantCreated={setSelectedSlug} />
              <OperatorsSection />
            </div>
          </TabsContent>
          <TabsContent value="settings" className="mt-6">
            <SettingsTab tenant={selectedTenant} />
          </TabsContent>
        </Tabs>
      </main>

      <Footer />
    </div>
  )
}

// ─── Tenant links panel (admin-only — shows tenant entry URLs) ───────────────

function TenantLinksPanel({
  tenants,
  loading,
}: {
  tenants: Tenant[]
  loading: boolean
}) {
  const [origin, setOrigin] = React.useState('')
  React.useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  function copyUrl(slug: string) {
    const url = (origin || window.location.origin) + `/t/${encodeURIComponent(slug)}`
    navigator.clipboard.writeText(url).then(() => {
      toast.success('URL copied', { description: url })
    }).catch(() => {
      toast.error('Copy failed')
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ExternalLink className="size-4 text-emerald-600 dark:text-emerald-400" />
          Tenant Entry URLs
        </CardTitle>
        <CardDescription>
          Each tenant has an isolated entry page at <code className="font-mono">/t/&lt;slug&gt;</code>. Share the URL
          with staff and clients — they won&apos;t see other tenants.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {loading ? (
          <div className="space-y-2 px-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : tenants.length === 0 ? (
          <div className="text-muted-foreground px-6 py-6 text-sm">
            No tenants yet — create one below.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-xs">
                  <th className="text-left font-medium px-6 py-2">Tenant</th>
                  <th className="text-left font-medium py-2">Entry URL</th>
                  <th className="text-right font-medium px-6 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id} className="border-b last:border-b-0">
                    <td className="px-6 py-3">
                      <div className="flex flex-col">
                        <span className="font-medium">{t.name}</span>
                        <code className="text-muted-foreground font-mono text-xs">{t.slug}</code>
                      </div>
                    </td>
                    <td className="py-3">
                      <code className="text-xs font-mono text-emerald-600 dark:text-emerald-400">/t/{t.slug}</code>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => copyUrl(t.slug)}>
                              <Copy className="size-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Copy URL</TooltipContent>
                        </Tooltip>
                        <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0">
                          <a href={`/t/${encodeURIComponent(t.slug)}`} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Header ──────────────────────────────────────────────────────────────────

function Header({
  tenants,
  tenantsLoading,
  value,
  onChange,
}: {
  tenants: Tenant[]
  tenantsLoading: boolean
  value: string
  onChange: (slug: string) => void
}) {
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
      <div className="container mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-600 text-white flex size-9 items-center justify-center rounded-lg shadow-sm dark:bg-emerald-500 dark:text-emerald-950">
            <Wifi className="size-5" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-foreground text-base font-semibold leading-tight sm:text-lg">
              Hotspot Billing
            </h1>
            <p className="text-muted-foreground text-xs">
              Mobile-money-funded vouchers · Uganda
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <TenantSwitcher
            tenants={tenants}
            value={value}
            onChange={onChange}
            loading={tenantsLoading}
          />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

// ─── Footer ──────────────────────────────────────────────────────────────────

function Footer() {
  return (
    <footer className="mt-auto border-t bg-background">
      <div className="container mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="text-muted-foreground flex items-center gap-1.5">
          <Activity className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            Hotspot Billing System · RADIUS-enforced · Per-tenant SQLite
            isolation
          </span>
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex items-center gap-1">
            <Lock className="size-3" />
            Idempotent webhook minting
          </span>
          <span className="text-border">·</span>
          <span>Crockford-base32 voucher codes</span>
          <span className="text-border">·</span>
          <span>MTN MoMo + Airtel Money</span>
        </div>
      </div>
    </footer>
  )
}

// ─── Empty / disabled prompts ────────────────────────────────────────────────

function NoTenantSelected({
  tenants,
  loading,
}: {
  tenants: Tenant[]
  loading: boolean
}) {
  return (
    <div className="bg-muted/40 mb-6 flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center">
      <Building2 className="text-muted-foreground size-7" />
      {loading ? (
        <p className="text-muted-foreground text-sm">Loading tenants…</p>
      ) : tenants.length === 0 ? (
        <>
          <p className="text-foreground text-sm font-medium">
            No tenants exist yet
          </p>
          <p className="text-muted-foreground max-w-md text-xs">
            Switch to the <span className="font-medium">Tenants</span> tab to
            create your first tenant and provision its billing database.
          </p>
        </>
      ) : (
        <>
          <p className="text-foreground text-sm font-medium">
            Select a tenant to begin
          </p>
          <p className="text-muted-foreground max-w-md text-xs">
            Pick a tenant from the dropdown in the header. The Tenants tab is
            always available — other tabs unlock once a tenant is selected.
          </p>
        </>
      )}
    </div>
  )
}

function DisabledHint() {
  return (
    <div className="bg-muted/30 flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
      <Lock className="text-muted-foreground size-6" />
      <p className="text-foreground text-sm font-medium">
        Pick a tenant first
      </p>
      <p className="text-muted-foreground max-w-md text-xs">
        Use the dropdown in the top-right header to choose a tenant. This tab
        will then unlock.
      </p>
    </div>
  )
}
