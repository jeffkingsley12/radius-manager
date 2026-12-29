'use client'

import * as React from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CircleDollarSign,
  Coins,
  Loader2,
  Package,
  Receipt,
  Ticket,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { EmptyState, ErrorAlert, ProviderBadge } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import {
  formatCurrency,
  formatCurrencyCompact,
  formatDateTime,
  formatShortDate,
  formatVoucherCode,
  truncateId,
  type CurrencyConfig,
} from './format'

// ─── Types (mirror /api/reports/sales response) ──────────────────────────────

interface SalesSummary {
  totalRevenue: number
  voucherCount: number
  avgOrderValue: number
  prevRevenue: number
  revenueTrendPct: number
}

interface ByProviderRow {
  provider: string
  revenue: number
  count: number
}

interface ByPlanRow {
  id: string
  planName: string
  radiusGroup: string
  revenue: number
  count: number
}

interface RevenueByDay {
  date: string
  revenue: number
  count: number
}

interface RecentTxn {
  transactionId: string
  phone: string
  voucher: string
  amountUgx: number
  provider: string | null
  date: string
}

interface SalesReport {
  tenant: { slug: string; name: string }
  range: { from: string; to: string }
  summary: SalesSummary
  byProvider: ByProviderRow[]
  byPlan: ByPlanRow[]
  revenueByDay: RevenueByDay[]
  topPlans: ByPlanRow[]
  recent: RecentTxn[]
}

interface PlansResp {
  plans: { id: string; name: string; active: boolean }[]
}

// Provider → color mapping. MTN = amber/yellow, Airtel = red, others = slate.
const PROVIDER_COLORS: Record<string, string> = {
  mtn: '#f59e0b',
  airtel: '#dc2626',
  unknown: '#64748b',
}
function providerColor(name: string): string {
  return PROVIDER_COLORS[name.toLowerCase()] ?? '#64748b'
}
function providerLabel(name: string): string {
  const lower = name.toLowerCase()
  if (lower === 'mtn') return 'MTN'
  if (lower === 'airtel') return 'Airtel'
  return name
}

// Format a Date as YYYY-MM-DD for <input type="date">.
function toDateInput(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// Parse a YYYY-MM-DD string into a Date at start-of-day local time.
function fromDateInput(value: string): Date | null {
  if (!value) return null
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d, 0, 0, 0, 0)
}

// ─── Component ───────────────────────────────────────────────────────────────

interface ReportsTabProps {
  tenant: string
}

export function ReportsTab({ tenant }: ReportsTabProps) {
  const { currency } = useCurrency()

  // Default range: last 30 days. We compute "now" once per mount via the
  // useState initializer so the range doesn't shift on re-render but also
  // doesn't depend on a ref (refs aren't allowed in render paths).
  const [fromStr, setFromStr] = React.useState(() => {
    const today = new Date()
    return toDateInput(
      new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000),
    )
  })
  const [toStr, setToStr] = React.useState(() => toDateInput(new Date()))

  // Submitted range — only changes when the user clicks "Apply" or a preset.
  const [appliedFrom, setAppliedFrom] = React.useState(fromStr)
  const [appliedTo, setAppliedTo] = React.useState(toStr)

  const fromIso = React.useMemo(() => {
    const d = fromDateInput(appliedFrom)
    return d ? d.toISOString() : null
  }, [appliedFrom])
  const toIso = React.useMemo(() => {
    const d = fromDateInput(appliedTo)
    if (!d) return null
    // End of day so the "to" date includes that whole day.
    d.setHours(23, 59, 59, 999)
    return d.toISOString()
  }, [appliedTo])

  const url = React.useMemo(() => {
    const base = `/api/reports/sales?tenant=${encodeURIComponent(tenant)}`
    if (!fromIso || !toIso) return base
    return `${base}&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`
  }, [tenant, fromIso, toIso])

  const {
    data,
    loading,
    error,
  } = useApi<SalesReport>(url, [tenant, fromIso, toIso])

  // Plans — separate fetch so we can show the "Active Plans" stat.
  const { data: plansData } = useApi<PlansResp>(
    `/api/plans?tenant=${encodeURIComponent(tenant)}`,
    [tenant],
  )
  const activePlans = (plansData?.plans ?? []).filter((p) => p.active).length

  function applyRange() {
    if (!fromDateInput(fromStr) || !fromDateInput(toStr)) {
      toast.error('Pick valid From and To dates.')
      return
    }
    setAppliedFrom(fromStr)
    setAppliedTo(toStr)
  }

  function applyPreset(days: number) {
    const to = new Date()
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000)
    const f = toDateInput(from)
    const t = toDateInput(to)
    setFromStr(f)
    setToStr(t)
    setAppliedFrom(f)
    setAppliedTo(t)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Date range bar */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="size-4 text-emerald-600 dark:text-emerald-400" />
            Sales Report
          </CardTitle>
          <CardDescription>
            Revenue, voucher sales, and provider breakdown for{' '}
            <span className="text-foreground font-medium">
              {data?.tenant.name ?? tenant}
            </span>
            . Pick a date range or use a preset.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rep-from" className="text-xs">
                From
              </Label>
              <Input
                id="rep-from"
                type="date"
                value={fromStr}
                max={toStr}
                onChange={(e) => setFromStr(e.target.value)}
                className="w-44"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rep-to" className="text-xs">
                To
              </Label>
              <Input
                id="rep-to"
                type="date"
                value={toStr}
                min={fromStr}
                onChange={(e) => setToStr(e.target.value)}
                className="w-44"
              />
            </div>
            <Button
              onClick={applyRange}
              disabled={loading}
              className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
            >
              Apply
            </Button>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => applyPreset(7)}
                className="h-9"
              >
                Last 7d
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => applyPreset(30)}
                className="h-9"
              >
                Last 30d
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => applyPreset(90)}
                className="h-9"
              >
                Last 90d
              </Button>
            </div>
            {data?.range ? (
              <span className="text-muted-foreground ml-auto text-xs">
                {formatDateTime(data.range.from)} →{' '}
                {formatDateTime(data.range.to)}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <ErrorAlert message={error} />
      ) : (
        <>
          {/* Summary cards */}
          <section
            aria-label="Summary"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <SummaryCard
              label="Total Revenue"
              value={
                data
                  ? formatCurrency(data.summary.totalRevenue, currency)
                  : undefined
              }
              icon={CircleDollarSign}
              accent="emerald"
              loading={loading}
              trend={data?.summary.revenueTrendPct}
              hint={
                data
                  ? `Prev: ${formatCurrency(data.summary.prevRevenue, currency)}`
                  : undefined
              }
            />
            <SummaryCard
              label="Vouchers Sold"
              value={data ? String(data.summary.voucherCount) : undefined}
              icon={Ticket}
              accent="amber"
              loading={loading}
              hint="Completed payments in range"
            />
            <SummaryCard
              label="Avg Order Value"
              value={
                data
                  ? formatCurrency(data.summary.avgOrderValue, currency)
                  : undefined
              }
              icon={Coins}
              accent="sky"
              loading={loading}
            />
            <SummaryCard
              label="Active Plans"
              value={plansData ? String(activePlans) : undefined}
              icon={Package}
              accent="violet"
              loading={!plansData}
              hint={`${plansData?.plans.length ?? 0} total plans`}
            />
          </section>

          {/* Revenue chart + by-provider donut */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Revenue over time
                </CardTitle>
                <CardDescription>
                  Daily completed-payment revenue. Y-axis uses compact
                  formatting.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-[280px] w-full" />
                ) : data && data.revenueByDay.length > 0 ? (
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.revenueByDay}
                        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="repRevFill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#10b981"
                              stopOpacity={0.45}
                            />
                            <stop
                              offset="100%"
                              stopColor="#10b981"
                              stopOpacity={0}
                            />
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
                          tick={{
                            fill: 'var(--muted-foreground)',
                            fontSize: 12,
                          }}
                          minTickGap={16}
                        />
                        <YAxis
                          tickFormatter={(v: number) =>
                            formatCurrencyCompact(v as number)
                          }
                          tickLine={false}
                          axisLine={false}
                          tick={{
                            fill: 'var(--muted-foreground)',
                            fontSize: 12,
                          }}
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
                          labelFormatter={(label: string) =>
                            formatShortDate(label)
                          }
                          formatter={(value: number) => [
                            formatCurrency(value, currency),
                            'Revenue',
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill="url(#repRevFill)"
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyState
                    icon={TrendingUp}
                    title="No revenue in this range"
                    description="Completed payments in the selected range will appear here."
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Receipt className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Revenue by provider
                </CardTitle>
                <CardDescription>
                  MTN MoMo vs Airtel Money split.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-[240px] w-full" />
                ) : data && data.byProvider.length > 0 ? (
                  <div className="flex flex-col gap-4">
                    <div className="h-[200px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.byProvider.map((p) => ({
                              name: providerLabel(p.provider),
                              value: p.revenue,
                              raw: p,
                            }))}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={80}
                            paddingAngle={2}
                            stroke="var(--background)"
                            strokeWidth={2}
                          >
                            {data.byProvider.map((p) => (
                              <Cell
                                key={p.provider}
                                fill={providerColor(p.provider)}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              background: 'var(--popover)',
                              border: '1px solid var(--border)',
                              borderRadius: '0.5rem',
                              color: 'var(--popover-foreground)',
                              fontSize: '0.85rem',
                            }}
                            formatter={(value: number, _name, item) => {
                              const raw = (
                                item?.payload?.raw as ByProviderRow | undefined
                              )
                              const count = raw?.count ?? 0
                              return [
                                `${formatCurrency(
                                  value,
                                  currency,
                                )} · ${count} txn${count === 1 ? '' : 's'}`,
                                providerLabel(raw?.provider ?? ''),
                              ]
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="flex flex-col gap-2">
                      {data.byProvider
                        .slice()
                        .sort((a, b) => b.revenue - a.revenue)
                        .map((p) => (
                          <li
                            key={p.provider}
                            className="flex items-center justify-between gap-2 text-sm"
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="size-2.5 rounded-full"
                                style={{
                                  background: providerColor(p.provider),
                                }}
                              />
                              <ProviderBadge provider={p.provider} />
                            </span>
                            <span className="flex items-baseline gap-1.5 tabular-nums">
                              <span className="text-foreground font-medium">
                                {formatCurrency(p.revenue, currency)}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                · {p.count}
                              </span>
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ) : (
                  <EmptyState
                    icon={Receipt}
                    title="No provider data"
                    description="Completed payments in the range will be summarized here."
                  />
                )}
              </CardContent>
            </Card>
          </section>

          {/* Top plans + by-plan table */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Revenue by plan
                </CardTitle>
                <CardDescription>
                  Breakdown of voucher sales per plan, sorted by revenue
                  descending.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0">
                {loading ? (
                  <div className="space-y-2 px-6">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : data && data.byPlan.length > 0 ? (
                  <ByPlanTable
                    rows={data.byPlan}
                    currency={currency}
                    totalRevenue={data.summary.totalRevenue}
                  />
                ) : (
                  <EmptyState
                    icon={Package}
                    title="No plan sales in this range"
                    description="Completed orders per plan will appear here."
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Top 5 plans
                </CardTitle>
                <CardDescription>
                  Best-selling plans by revenue.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </div>
                ) : data && data.topPlans.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {data.topPlans.map((p, idx) => (
                      <li
                        key={p.id}
                        className="bg-muted/40 flex items-center gap-3 rounded-lg border px-3 py-2.5"
                      >
                        <div className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20 flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-semibold ring-1">
                          {idx + 1}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-sm font-medium">
                            {p.planName}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {p.count} voucher{p.count === 1 ? '' : 's'}
                          </span>
                        </div>
                        <span className="tabular-nums text-sm font-semibold">
                          {formatCurrency(p.revenue, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={TrendingUp}
                    title="No top plans yet"
                    description="Top-performing plans will appear here."
                  />
                )}
              </CardContent>
            </Card>
          </section>

          {/* Recent transactions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="size-4 text-emerald-600 dark:text-emerald-400" />
                Recent transactions
              </CardTitle>
              <CardDescription>
                Last 20 completed payments in the selected range.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {loading ? (
                <div className="max-h-[60vh] space-y-2 overflow-y-auto px-6">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : data && data.recent.length > 0 ? (
                <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
                  <Table>
                    <TableHeader className="bg-card sticky top-0 z-10">
                      <TableRow>
                        <TableHead className="pl-6">Date</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Voucher</TableHead>
                        <TableHead>Transaction</TableHead>
                        <TableHead>Provider</TableHead>
                        <TableHead className="pr-6 text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recent.map((t) => (
                        <TableRow key={`${t.transactionId}-${t.voucher}`}>
                          <TableCell className="pl-6 text-xs">
                            {formatDateTime(t.date)}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {t.phone}
                          </TableCell>
                          <TableCell>
                            <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wider">
                              {formatVoucherCode(t.voucher)}
                            </code>
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono text-xs">
                            {truncateId(t.transactionId)}
                          </TableCell>
                          <TableCell>
                            <ProviderBadge provider={t.provider} />
                          </TableCell>
                          <TableCell className="pr-6 text-right tabular-nums">
                            {formatCurrency(t.amountUgx, currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  icon={Receipt}
                  title="No recent transactions"
                  description="Completed payments in the selected range will appear here."
                />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

// ─── Summary card with trend indicator ───────────────────────────────────────

const summaryAccents: Record<
  'emerald' | 'amber' | 'sky' | 'violet',
  string
> = {
  emerald:
    'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20',
  sky: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-1 ring-teal-500/20',
  violet:
    'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 ring-1 ring-fuchsia-500/20',
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  accent,
  loading,
  hint,
  trend,
}: {
  label: string
  value: string | undefined
  icon: React.ComponentType<{ className?: string }>
  accent: 'emerald' | 'amber' | 'sky' | 'violet'
  loading: boolean
  hint?: string
  trend?: number
}) {
  const hasTrend = typeof trend === 'number' && Number.isFinite(trend)
  const isUp = (trend ?? 0) > 0
  const isFlat = (trend ?? 0) === 0
  return (
    <Card className="py-0">
      <CardContent className="flex items-start gap-4 p-5">
        <div
          className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${summaryAccents[accent]}`}
        >
          <Icon className="size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-muted-foreground truncate text-xs font-medium uppercase tracking-wide">
            {label}
          </span>
          {loading ? (
            <Skeleton className="h-6 w-24" />
          ) : (
            <span className="text-foreground truncate text-2xl font-semibold tabular-nums">
              {value ?? '—'}
            </span>
          )}
          <div className="flex items-center gap-2">
            {hasTrend ? (
              <Badge
                className={
                  isFlat
                    ? 'border-transparent bg-muted text-muted-foreground hover:bg-muted'
                    : isUp
                      ? 'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                      : 'border-transparent bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-500/15'
                }
              >
                {isFlat ? (
                  <TrendingUp className="size-3" />
                ) : isUp ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )}
                {isUp ? '+' : ''}
                {trend}%
              </Badge>
            ) : null}
            {hint ? (
              <span className="text-muted-foreground truncate text-xs">
                {hint}
              </span>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Revenue by plan table ───────────────────────────────────────────────────

function ByPlanTable({
  rows,
  currency,
  totalRevenue,
}: {
  rows: ByPlanRow[]
  currency: CurrencyConfig
  totalRevenue: number
}) {
  const sorted = React.useMemo(
    () => rows.slice().sort((a, b) => b.revenue - a.revenue),
    [rows],
  )
  const max = sorted[0]?.revenue ?? 0
  return (
    <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
      <Table>
        <TableHeader className="bg-card sticky top-0 z-10">
          <TableRow>
            <TableHead className="pl-6">Plan</TableHead>
            <TableHead className="text-center">Vouchers</TableHead>
            <TableHead>Revenue share</TableHead>
            <TableHead className="pr-6 text-right">Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((p) => {
            const pct =
              totalRevenue > 0 ? Math.round((p.revenue / totalRevenue) * 100) : 0
            const barPct = max > 0 ? Math.round((p.revenue / max) * 100) : 0
            return (
              <TableRow key={p.id}>
                <TableCell className="pl-6">
                  <div className="flex flex-col">
                    <span className="font-medium">{p.planName}</span>
                    <span className="text-muted-foreground font-mono text-xs">
                      {p.radiusGroup}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-center tabular-nums">
                  {p.count}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Progress
                      value={barPct}
                      className="bg-muted h-2 w-24 sm:w-32"
                    />
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {pct}%
                    </span>
                  </div>
                </TableCell>
                <TableCell className="pr-6 text-right tabular-nums">
                  {formatCurrency(p.revenue, currency)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
