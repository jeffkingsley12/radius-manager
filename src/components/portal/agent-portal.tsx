'use client'

import * as React from 'react'
import { AlertCircle, CheckCircle2, Copy, Loader2, LogOut, Mail, Phone, ShoppingBag, Ticket, TrendingUp, User, UserPlus, Wallet, Wifi } from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ThemeToggle } from '@/components/theme-toggle'

import { useApi } from '@/components/dashboard/use-api'
import { formatCurrency, formatDateTime, type Plan } from '@/components/dashboard/format'

interface AgentProfile {
  agent: { id: string; name: string; phone: string; email: string | null; status: string; commissionRate: number; floatBalance: number; totalSales: number; totalCommission: number }
  tenant: { slug: string; name: string }
}
interface PlansResp { plans: Plan[] }
interface SaleItem { id: string; voucherCode: string; retailPrice: number; wholesalePrice: number; commissionRate: number; commission: number; createdAt: string }
interface SalesResp { sales: SaleItem[] }
interface SellResult { ok: boolean; voucher: { code: string; password: string; planName: string; retailPrice: number; wholesalePrice: number; commission: number; commissionRate: number }; agent: { floatBalance: number; totalSales: number; totalCommission: number }; message: string }

export function AgentPortal({ slug, onLoggedOut }: { slug: string; onLoggedOut: () => void }) {
  const [sessionState, setSessionState] = React.useState<'checking' | 'logged-in' | 'logged-out'>('checking')

  // Check if there's an active session by calling /api/agent-auth/me
  // The cookie is HttpOnly so we can't read it from JavaScript — we rely on
  // the browser automatically sending it with the fetch request.
  React.useEffect(() => {
    let cancelled = false
    fetch('/api/agent-auth/me')
      .then((res) => {
        if (cancelled) return
        if (res.ok) {
          setSessionState('logged-in')
        } else {
          setSessionState('logged-out')
        }
      })
      .catch(() => {
        if (!cancelled) setSessionState('logged-out')
      })
    return () => { cancelled = true }
  }, [])

  async function handleLogout() {
    await fetch('/api/agent-auth/logout', { method: 'POST' })
    setSessionState('logged-out')
    onLoggedOut()
  }

  if (sessionState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (sessionState === 'logged-out') {
    return <AgentAuthPage slug={slug} onLoggedIn={() => setSessionState('logged-in')} />
  }

  return <AgentDashboard slug={slug} onLogout={handleLogout} />
}

// ─── Auth Page (Login + Signup toggle) ───────────────────────────────────────

function AgentAuthPage({ slug, onLoggedIn }: { slug: string; onLoggedIn: () => void }) {
  const [mode, setMode] = React.useState<'login' | 'signup'>('login')

  // Login state
  const [loginPhone, setLoginPhone] = React.useState('')
  const [loginPassword, setLoginPassword] = React.useState('')
  const [loginLoading, setLoginLoading] = React.useState(false)
  const [loginError, setLoginError] = React.useState<string | null>(null)

  // Signup state
  const [signupName, setSignupName] = React.useState('')
  const [signupPhone, setSignupPhone] = React.useState('')
  const [signupEmail, setSignupEmail] = React.useState('')
  const [signupPassword, setSignupPassword] = React.useState('')
  const [signupLoading, setSignupLoading] = React.useState(false)
  const [signupError, setSignupError] = React.useState<string | null>(null)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); setLoginLoading(true); setLoginError(null)
    try {
      const res = await fetch('/api/agent-auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tenantSlug: slug, phone: loginPhone, password: loginPassword }) })
      const data = await res.json()
      if (!res.ok) { setLoginError(data.error || 'Login failed'); return }
      toast.success(`Welcome, ${data.agent.name}!`); onLoggedIn()
    } catch { setLoginError('Network error') } finally { setLoginLoading(false) }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault(); setSignupLoading(true); setSignupError(null)
    try {
      const res = await fetch('/api/agent-auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tenantSlug: slug, name: signupName, phone: signupPhone, email: signupEmail || undefined, password: signupPassword }) })
      const data = await res.json()
      if (!res.ok) { setSignupError(data.error || 'Signup failed'); return }
      toast.success(data.message || 'Account created!'); onLoggedIn()
    } catch { setSignupError('Network error') } finally { setSignupLoading(false) }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="container mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white flex size-9 items-center justify-center rounded-lg"><Wifi className="size-5" /></div>
            <div><h1 className="text-sm font-bold">Agent Portal</h1><p className="text-xs text-muted-foreground">Sell vouchers, track commission</p></div>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="text-xs text-muted-foreground hover:text-foreground">Back to admin</a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="flex gap-2 mb-2">
              <button
                onClick={() => { setMode('login'); setLoginError(null); setSignupError(null) }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${mode === 'login' ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <User className="size-3.5" /> Sign in
              </button>
              <button
                onClick={() => { setMode('signup'); setLoginError(null); setSignupError(null) }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${mode === 'signup' ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <UserPlus className="size-3.5" /> Sign up
              </button>
            </div>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="size-5 text-emerald-600 dark:text-emerald-400" />
              {mode === 'login' ? 'Agent Login' : 'Become an Agent'}
            </CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Enter your phone number and password to access your dashboard.'
                : 'Register as a reseller agent. Your account will be reviewed by the operator before you can start selling.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mode === 'login' ? (
              <>
                {loginError ? <Alert className="mb-4 border-red-500/30 bg-red-500/10"><AlertCircle className="size-4" /><AlertDescription className="text-sm">{loginError}</AlertDescription></Alert> : null}
                <form className="flex flex-col gap-3" onSubmit={handleLogin}>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-phone"><span className="flex items-center gap-1"><Phone className="size-3" />Phone number</span></Label>
                    <Input id="login-phone" type="tel" value={loginPhone} onChange={(e) => setLoginPhone(e.target.value)} placeholder="0701234567 or +256701234567" className="font-mono" autoFocus />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <Input id="login-password" type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="••••••••" />
                  </div>
                  <Button type="submit" disabled={loginLoading} className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950">
                    {loginLoading ? <Loader2 className="size-4 animate-spin" /> : null}Sign in
                  </Button>
                </form>
                <p className="mt-4 text-xs text-muted-foreground text-center">
                  No account? <button onClick={() => setMode('signup')} className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium">Sign up as an agent</button>
                </p>
              </>
            ) : (
              <>
                {signupError ? <Alert className="mb-4 border-red-500/30 bg-red-500/10"><AlertCircle className="size-4" /><AlertDescription className="text-sm">{signupError}</AlertDescription></Alert> : null}
                <form className="flex flex-col gap-3" onSubmit={handleSignup}>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name"><span className="flex items-center gap-1"><User className="size-3" />Full name / Business name *</span></Label>
                    <Input id="signup-name" value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="e.g. Kamwokya Kiosk" autoFocus />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-phone"><span className="flex items-center gap-1"><Phone className="size-3" />Phone number (mobile money) *</span></Label>
                    <Input id="signup-phone" type="tel" value={signupPhone} onChange={(e) => setSignupPhone(e.target.value)} placeholder="0701234567 or +256701234567" className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email"><span className="flex items-center gap-1"><Mail className="size-3" />Email (optional)</span></Label>
                    <Input id="signup-email" type="email" value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} placeholder="agent@example.com" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password">Password *</Label>
                    <Input id="signup-password" type="password" value={signupPassword} onChange={(e) => setSignupPassword(e.target.value)} placeholder="Minimum 4 characters" />
                  </div>
                  <Button type="submit" disabled={signupLoading} className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950">
                    {signupLoading ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}Create Account
                  </Button>
                </form>
                <p className="mt-4 text-xs text-muted-foreground text-center">
                  Already have an account? <button onClick={() => setMode('login')} className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium">Sign in</button>
                </p>
                <div className="mt-3 rounded-md bg-amber-500/10 border border-amber-500/20 px-3 py-2">
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    After signup, your account is <strong>pending operator approval</strong>. The operator will set your commission rate and top up your float before you can start selling.
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>

      <footer className="mt-auto border-t bg-background">
        <div className="container mx-auto flex max-w-7xl px-4 py-4 text-xs sm:px-6 lg:px-8">
          <span className="text-muted-foreground">Agent Portal · Hotspot Billing System</span>
        </div>
      </footer>
    </div>
  )
}

// ─── Agent Dashboard ─────────────────────────────────────────────────────────

function AgentDashboard({ slug, onLogout }: { slug: string; onLogout: () => void }) {
  const { data: profile, loading: profileLoading, error: profileError, refetch: refetchProfile } = useApi<AgentProfile>('/api/agent-auth/me', [])
  const { data: plansData } = useApi<PlansResp>(`/api/plans?tenant=${encodeURIComponent(slug)}`, [slug])
  const { data: salesData } = useApi<SalesResp>('/api/agent/sales', [])
  const [selectedPlan, setSelectedPlan] = React.useState<string>(''); const [customerPhone, setCustomerPhone] = React.useState(''); const [selling, setSelling] = React.useState(false); const [lastVoucher, setLastVoucher] = React.useState<SellResult['voucher'] | null>(null); const [copied, setCopied] = React.useState(false)
  const plans = plansData?.plans.filter((p) => p.active) ?? []; const sales = salesData?.sales ?? []; const agent = profile?.agent

  React.useEffect(() => { if (!selectedPlan && plans.length > 0) setSelectedPlan(plans[0].id) }, [plans, selectedPlan])

  async function handleSell(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlan) { toast.error('Select a plan'); return }
    setSelling(true); setLastVoucher(null)
    try {
      const res = await fetch('/api/agent/sell', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planId: selectedPlan, customerPhone: customerPhone || undefined }) })
      const data: SellResult = await res.json()
      if (!res.ok) { toast.error(data.error || data.message || 'Sale failed'); return }
      toast.success(data.message); setLastVoucher(data.voucher); refetchProfile(); window.location.reload()
    } catch { toast.error('Network error') } finally { setSelling(false) }
  }

  async function handleCopy() { if (!lastVoucher) return; try { await navigator.clipboard.writeText(`Voucher: ${lastVoucher.code}\nPassword: ${lastVoucher.password}`); setCopied(true); toast.success('Copied'); setTimeout(() => setCopied(false), 2000) } catch { toast.error('Copy failed') } }

  if (profileLoading) return <div className="flex min-h-screen flex-col bg-background"><div className="container mx-auto max-w-7xl px-4 py-6"><Skeleton className="h-20 w-full" /><Skeleton className="mt-4 h-64 w-full" /></div></div>
  if (profileError || !agent) return <div className="flex min-h-screen items-center justify-center"><Card className="max-w-md"><CardContent className="p-6"><Alert className="border-red-500/30 bg-red-500/10"><AlertCircle className="size-4" /><AlertTitle>Session expired</AlertTitle><AlertDescription>{profileError || 'Please log in again.'}</AlertDescription></Alert><Button onClick={onLogout} className="mt-4 w-full">Back to login</Button></CardContent></Card></div>

  const commissionPct = (agent.commissionRate * 100).toFixed(0)

  // Pending approval — show a different view
  if (agent.status === 'pending') {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
          <div className="container mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="bg-amber-500 text-white flex size-9 items-center justify-center rounded-lg"><Wallet className="size-5" /></div>
              <div><h1 className="text-sm font-bold">{agent.name}</h1><p className="text-xs text-muted-foreground">{profile?.tenant.name} · Pending Approval</p></div>
            </div>
            <Button variant="ghost" size="sm" onClick={onLogout}><LogOut className="size-4" />Logout</Button>
          </div>
        </header>
        <main className="container mx-auto w-full max-w-2xl flex-1 px-4 py-12">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="size-5 text-amber-500" />
                Account Pending Approval
              </CardTitle>
              <CardDescription>Your agent account is waiting for operator approval.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert className="border-amber-500/30 bg-amber-500/10">
                <AlertCircle className="size-4" />
                <AlertTitle>What happens next?</AlertTitle>
                <AlertDescription>
                  <ol className="mt-2 space-y-1 text-xs list-decimal pl-4">
                    <li>The operator reviews your registration</li>
                    <li>They set your commission rate (percentage per sale)</li>
                    <li>They top up your float (prepaid credit for buying vouchers)</li>
                    <li>They activate your account</li>
                    <li>You can start selling vouchers and earning commission!</li>
                  </ol>
                </AlertDescription>
              </Alert>
              <div className="rounded-md border p-4 space-y-2">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Name:</span><span className="font-medium">{agent.name}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Phone:</span><span className="font-mono">{agent.phone}</span></div>
                {agent.email ? <div className="flex justify-between text-sm"><span className="text-muted-foreground">Email:</span><span>{agent.email}</span></div> : null}
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Status:</span><Badge className="border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-300">pending</Badge></div>
              </div>
              <p className="text-xs text-muted-foreground text-center">
                Contact the operator if you have questions about your approval status.
              </p>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  // Suspended/archived
  if (agent.status !== 'active') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="max-w-md"><CardContent className="p-6">
          <Alert className="border-red-500/30 bg-red-500/10"><AlertCircle className="size-4" /><AlertTitle>Account {agent.status}</AlertTitle><AlertDescription>Contact the operator for assistance.</AlertDescription></Alert>
          <Button onClick={onLogout} className="mt-4 w-full">Back to login</Button>
        </CardContent></Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur"><div className="container mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8"><div className="flex items-center gap-3"><div className="bg-emerald-600 text-white flex size-9 items-center justify-center rounded-lg"><Wallet className="size-5" /></div><div><h1 className="text-sm font-bold">{agent.name}</h1><p className="text-xs text-muted-foreground">{profile?.tenant.name} · Agent · {commissionPct}% commission</p></div></div><Button variant="ghost" size="sm" onClick={onLogout}><LogOut className="size-4" />Logout</Button></div></header>
      <main className="container mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8"><div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard icon={Wallet} label="Float balance" value={formatCurrency(agent.floatBalance)} tone={agent.floatBalance > 0 ? 'emerald' : 'amber'} />
          <SummaryCard icon={ShoppingBag} label="Total sales" value={String(agent.totalSales)} />
          <SummaryCard icon={TrendingUp} label="Commission earned" value={formatCurrency(agent.totalCommission)} />
          <SummaryCard icon={Ticket} label="Commission rate" value={`${commissionPct}%`} />
        </div>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><ShoppingBag className="size-4 text-emerald-600 dark:text-emerald-400" />Sell Voucher</CardTitle><CardDescription>Select a plan, generate a voucher, and sell it. Your float is debited the wholesale price; commission is earned automatically.</CardDescription></CardHeader><CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSell}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {plans.map((p) => { const wholesale = Math.round(p.priceUgx * (1 - agent.commissionRate)); const commission = p.priceUgx - wholesale; const isSelected = selectedPlan === p.id; return (
                <button key={p.id} type="button" onClick={() => setSelectedPlan(p.id)} className={`text-left rounded-lg border-2 p-3 transition-colors ${isSelected ? 'border-emerald-500 bg-emerald-500/5' : 'border-border hover:border-emerald-500/30'}`}>
                  <div className="flex items-center justify-between"><span className="font-medium text-sm">{p.name}</span><span className="text-lg font-bold">{formatCurrency(p.priceUgx)}</span></div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><Badge variant="secondary" className="text-[10px]">You pay: {formatCurrency(wholesale)}</Badge><Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px]">Earn: {formatCurrency(commission)}</Badge></div>
                </button>
              )})}
            </div>
            <div className="space-y-1.5"><Label htmlFor="customer-phone">Customer phone (optional)</Label><Input id="customer-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="2567xxxxxxxx" className="font-mono" /></div>
            {lastVoucher ? <Alert className="border-emerald-500/30 bg-emerald-500/10"><CheckCircle2 className="size-4" /><AlertTitle>Voucher generated!</AlertTitle><AlertDescription><div className="mt-2 space-y-1 text-sm"><div className="flex items-center justify-between"><span className="text-muted-foreground">Voucher code:</span><code className="font-mono font-bold text-base">{lastVoucher.code}</code></div><div className="flex items-center justify-between"><span className="text-muted-foreground">Password:</span><code className="font-mono font-bold">{lastVoucher.password}</code></div><div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Plan: {lastVoucher.planName}</span><span>Commission: {formatCurrency(lastVoucher.commission)}</span></div></div><Button size="sm" variant="outline" className="mt-2" onClick={handleCopy}>{copied ? <CheckCircle2 className="size-3" /> : <Copy className="size-3" />}{copied ? 'Copied!' : 'Copy details'}</Button></AlertDescription></Alert> : null}
            <Button type="submit" disabled={selling || !selectedPlan || agent.floatBalance <= 0} className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950">{selling ? <Loader2 className="size-4 animate-spin" /> : <Ticket className="size-4" />}Generate & Sell Voucher</Button>
            {agent.floatBalance <= 0 ? <p className="text-xs text-amber-600 dark:text-amber-400 text-center">Your float balance is 0. Contact the operator to top up.</p> : null}
          </form>
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><Ticket className="size-4 text-emerald-600 dark:text-emerald-400" />Sales History</CardTitle><CardDescription>Your recent voucher sales + commission earned.</CardDescription></CardHeader><CardContent className="px-0">
          {sales.length === 0 ? <div className="px-6 py-8 text-center text-sm text-muted-foreground">No sales yet. Sell your first voucher above!</div> : (
            <div className="max-h-80 overflow-y-auto"><Table><TableHeader className="sticky top-0 bg-background"><TableRow><TableHead className="pl-6">Voucher</TableHead><TableHead>Retail</TableHead><TableHead>You paid</TableHead><TableHead>Commission</TableHead><TableHead className="pr-6">Date</TableHead></TableRow></TableHeader><TableBody>
              {sales.map((s) => (<TableRow key={s.id}><TableCell className="pl-6 font-mono text-xs">{s.voucherCode}</TableCell><TableCell className="text-xs">{formatCurrency(s.retailPrice)}</TableCell><TableCell className="text-xs text-muted-foreground">{formatCurrency(s.wholesalePrice)}</TableCell><TableCell className="text-xs font-medium text-emerald-600 dark:text-emerald-400">+{formatCurrency(s.commission)}</TableCell><TableCell className="pr-6 text-xs text-muted-foreground">{formatDateTime(s.createdAt)}</TableCell></TableRow>))}
            </TableBody></Table></div>
          )}
        </CardContent></Card>
      </div></main>
      <footer className="mt-auto border-t bg-background"><div className="container mx-auto flex max-w-7xl px-4 py-4 text-xs sm:px-6 lg:px-8"><span className="text-muted-foreground">{profile?.tenant.name} · Agent Portal · Hotspot Billing System</span></div></footer>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, tone = 'neutral' }: { icon: React.ElementType; label: string; value: string; tone?: 'emerald' | 'amber' | 'neutral' }) {
  const toneClass = { emerald: 'text-emerald-600 dark:text-emerald-400', amber: 'text-amber-600 dark:text-amber-400', neutral: '' }[tone]
  return <Card><CardContent className="p-3"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="size-3" />{label}</div><div className={`text-lg font-bold mt-1 ${toneClass}`}>{value}</div></CardContent></Card>
}
