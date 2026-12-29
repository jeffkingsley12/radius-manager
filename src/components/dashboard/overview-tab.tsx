'use client'

import * as React from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CircleDollarSign,
  Loader2,
  Receipt,
  Rocket,
  TicketCheck,
} from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { toast } from 'sonner'

import { StatCard } from './stat-card'
import { MonitoringDashboard } from './monitoring-dashboard'
import { ErrorAlert, EmptyState } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import {
  formatCurrency,
  formatCurrencyCompact,
  formatShortDate,
  formatVoucherCode,
  type Plan,
  type Stats,
} from './format'

interface OverviewTabProps {
  tenant: string
}

export function OverviewTab({ tenant }: OverviewTabProps) {
  const { currency } = useCurrency()
  const statsUrl = `/api/stats?tenant=${encodeURIComponent(tenant)}`
  const plansUrl = `/api/plans?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch: refetchStats } = useApi<Stats>(
    statsUrl,
    [tenant],
  )
  const stats: Stats | null = data

  const { data: plansData } = useApi<{ plans: Plan[] }>(plansUrl, [tenant])
  const plans = plansData?.plans ?? []

  return (
    <div className="flex flex-col gap-6">
      {/* Stat cards */}
      <section
        aria-label="Key statistics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Total Revenue"
          value={stats ? formatCurrency(stats.totalRevenueUgx, currency) : '—'}
          icon={CircleDollarSign}
          accent="emerald"
          loading={loading}
          hint="From completed payments"
        />
        <StatCard
          label="Active Vouchers"
          value={stats ? String(stats.activeVouchers) : '—'}
          icon={TicketCheck}
          accent="amber"
          loading={loading}
          hint="RADIUS identities provisioned"
        />
        <StatCard
          label="Completed Orders"
          value={stats ? String(stats.completedOrders) : '—'}
          icon={Receipt}
          accent="sky"
          loading={loading}
          hint={`${stats?.pendingOrders ?? 0} pending · ${stats?.failedOrders ?? 0} failed`}
        />
        <StatCard
          label="Active Plans"
          value={stats ? String(stats.activePlans) : '—'}
          icon={Rocket}
          accent="violet"
          loading={loading}
          hint="Plans available for purchase"
        />
      </section>

      {/* Chart + simulate panel */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Revenue · last 7 days</CardTitle>
            <CardDescription>
              Daily total of completed mobile-money payments for{' '}
              <span className="text-foreground font-medium">
                {stats?.tenant.name ?? tenant}
              </span>
              .
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <ErrorAlert message={error} />
            ) : loading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : stats && stats.revenueByDay.length > 0 ? (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={stats.revenueByDay}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortDate}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      minTickGap={16}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatCurrencyCompact(v as number)}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--popover)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.5rem',
                        color: 'var(--popover-foreground)',
                        fontSize: '0.85rem',
                      }}
                      labelFormatter={(label: string) => formatShortDate(label)}
                      formatter={(value: number) => [formatCurrency(value, currency), 'Revenue']}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#revFill)"
                      dot={{ r: 3, fill: '#10b981', strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No revenue yet"
                description="Completed payments will appear here. Run a simulated payment to see the chart come alive."
              />
            )}
          </CardContent>
        </Card>

        <SimulatePaymentPanel
          tenant={tenant}
          plans={plans}
          loadingPlans={plansData === undefined}
          onDone={refetchStats}
          currency={currency}
        />
      </section>

      <MonitoringDashboard tenant={tenant} />
    </div>
  )
}

// ─── Simulate Payment panel ──────────────────────────────────────────────────

function SimulatePaymentPanel({
  tenant,
  plans,
  loadingPlans,
  onDone,
  currency,
}: {
  tenant: string
  plans: Plan[]
  loadingPlans: boolean
  onDone: () => void
  currency: import('./format').CurrencyConfig
}) {
  const [planId, setPlanId] = React.useState<string>('')
  const [phone, setPhone] = React.useState('256772123456')
  const [provider, setProvider] = React.useState<'mtn' | 'airtel'>('mtn')
  const [submitting, setSubmitting] = React.useState(false)
  const [result, setResult] = React.useState<{
    voucher: string
    password?: string
    alreadyProcessed: boolean
  } | null>(null)

  // Auto-select first plan when plans load
  React.useEffect(() => {
    if (!planId && plans.length > 0) {
      setPlanId(plans[0].id)
    }
  }, [plans, planId])

  const activePlans = plans.filter((p) => p.active)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!planId) {
      toast.error('Pick a plan to simulate a payment for.')
      return
    }
    if (!phone || phone.length < 8) {
      toast.error('Enter a valid phone number.')
      return
    }
    setSubmitting(true)
    setResult(null)
    try {
      const initRes = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenant, planId, phone, provider }),
      })
      const initJson = (await initRes.json().catch(() => ({}))) as {
        transactionId?: string
        error?: string
      }
      if (!initRes.ok || !initJson.transactionId) {
        throw new Error(initJson.error || `Initiate failed (${initRes.status})`)
      }
      const simRes = await fetch('/api/payments/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ transactionId: initJson.transactionId }),
      })
      const simJson = (await simRes.json().catch(() => ({}))) as {
        voucher?: string
        password?: string
        alreadyProcessed?: boolean
        error?: string
        status?: string
      }
      if (!simRes.ok) {
        throw new Error(simJson.error || `Simulate failed (${simRes.status})`)
      }
      setResult({
        voucher: simJson.voucher ?? '',
        password: simJson.password,
        alreadyProcessed: Boolean(simJson.alreadyProcessed),
      })
      toast.success('Payment simulated · voucher minted', {
        description: simJson.voucher
          ? `Code: ${formatVoucherCode(simJson.voucher)}`
          : undefined,
      })
      onDone()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Simulation failed', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Rocket className="size-4 text-emerald-600 dark:text-emerald-400" />
          Simulate Payment
        </CardTitle>
        <CardDescription>
          Walk a payment through the full webhook → minting path.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sim-plan">Plan</Label>
            {loadingPlans ? (
              <Skeleton className="h-9 w-full" />
            ) : (
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger id="sim-plan" className="w-full">
                  <SelectValue placeholder="Select plan…" />
                </SelectTrigger>
                <SelectContent>
                  {activePlans.length === 0 ? (
                    <div className="text-muted-foreground px-2 py-1.5 text-sm">
                      No active plans
                    </div>
                  ) : (
                    activePlans.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} · {formatCurrency(p.priceUgx, currency)}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sim-phone">Phone (MSISDN)</Label>
            <Input
              id="sim-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              placeholder="2567XXXXXXXX"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sim-provider">Provider</Label>
            <Select
              value={provider}
              onValueChange={(v) => setProvider(v as 'mtn' | 'airtel')}
            >
              <SelectTrigger id="sim-provider" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mtn">MTN MoMo</SelectItem>
                <SelectItem value="airtel">Airtel Money</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="submit"
            disabled={submitting || !planId}
            className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Processing…
              </>
            ) : (
              'Simulate Payment'
            )}
          </Button>

          {result ? (
            <Alert className="border-emerald-500/40 bg-emerald-500/10">
              <TicketCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              <AlertTitle>
                {result.alreadyProcessed
                  ? 'Payment was already processed'
                  : 'Voucher minted successfully'}
              </AlertTitle>
              <AlertDescription>
                <div className="flex flex-col gap-1">
                  <span>
                    Code:{' '}
                    <code className="bg-background rounded px-1.5 py-0.5 font-mono text-sm">
                      {formatVoucherCode(result.voucher)}
                    </code>
                  </span>
                  {result.password ? (
                    <span>
                      Password:{' '}
                      <code className="bg-background rounded px-1.5 py-0.5 font-mono text-sm">
                        {result.password}
                      </code>
                    </span>
                  ) : null}
                  <span className="text-muted-foreground text-xs">
                    Provisioned in <code className="font-mono">radcheck</code> +{' '}
                    <code className="font-mono">radusergroup</code>.
                  </span>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}
        </form>
      </CardContent>
    </Card>
  )
}
