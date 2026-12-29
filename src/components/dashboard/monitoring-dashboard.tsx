'use client'

import * as React from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Coins,
  Database,
  Radio,
  Server,
  TrendingUp,
  Users,
  Wifi,
  Zap,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ErrorAlert } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import { formatCurrency, humanizeSeconds } from './format'

// ─── Types ───────────────────────────────────────────────────────────────────

interface MonitoringData {
  tenant: { slug: string; name: string }
  timestamp: string
  activeSessions: { current: number; lastHour: number; last24h: number }
  voucherHealth: { total: number; healthy: number; expired: number; depletedCredits: number }
  revenuePulse: {
    todayRevenue: number
    todayMintCount: number
    avgDailyRevenue: number
    revenueTrendPct: number
    revenueByDay: { date: string; revenue: number; count: number }[]
  }
  tableSizes: {
    radCheck: number
    radUserGroup: number
    radGroupReply: number
    radGroupCheck: number
    radAcct: number
    nasIps: number
    userCredits: number
  }
  errorIndicators: { failedOrders: number; staleVoucherEntries: number; pendingOrders: number }
  statusServer: { reachable: boolean; note?: string }
}

// ─── Component ───────────────────────────────────────────────────────────────

interface MonitoringDashboardProps {
  tenant: string
}

export function MonitoringDashboard({ tenant }: MonitoringDashboardProps) {
  const url = `/api/monitoring?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error } = useApi<MonitoringData>(url, [tenant])
  const { currency } = useCurrency()

  if (error) {
    return (
      <Card>
        <CardContent className="pt-6">
          <ErrorAlert message={error} />
        </CardContent>
      </Card>
    )
  }

  if (loading || !data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="size-4 text-emerald-600 dark:text-emerald-400" />
            System Health
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="mt-4 h-40 w-full" />
        </CardContent>
      </Card>
    )
  }

  const hasErrors =
    data.errorIndicators.failedOrders > 0 ||
    data.errorIndicators.pendingOrders > 0 ||
    data.errorIndicators.staleVoucherEntries > 0

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Activity className="size-4 text-emerald-600 dark:text-emerald-400" />
            System Health
          </span>
          {hasErrors ? (
            <Badge className="border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15">
              <AlertTriangle className="size-3" />
              {data.errorIndicators.failedOrders + data.errorIndicators.pendingOrders} attention needed
            </Badge>
          ) : (
            <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
              <Wifi className="size-3" />
              all clear
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Derived operational metrics from the billing + RADIUS data stores.
          {data.statusServer.reachable
            ? ' Live FreeRADIUS stats are available.'
            : ' FreeRADIUS runtime stats unavailable (status server not reachable).'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* ─── Status server banner ────────────────────────────────────── */}
        {!data.statusServer.reachable ? (
          <div className="border-border bg-muted/40 flex items-start gap-2 rounded-md border border-dashed p-3">
            <Radio className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <p className="text-muted-foreground text-xs">
              <strong className="text-foreground">FreeRADIUS status server not reachable.</strong>{' '}
              Runtime stats (access requests, accepts, rejects, queue lengths, thread counts) require
              FreeRADIUS running with the{' '}
              <code className="bg-muted rounded px-1 py-0.5 font-mono text-[10px]">status</code>{' '}
              virtual server enabled on port 18121. See the operational reference in Settings for setup
              instructions.
            </p>
          </div>
        ) : null}

        {/* ─── Top metrics row ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricTile
            icon={Wifi}
            label="Active sessions"
            value={String(data.activeSessions.current)}
            sublabel={`${data.activeSessions.last24h} in last 24h`}
            color="emerald"
          />
          <MetricTile
            icon={Users}
            label="Healthy vouchers"
            value={String(data.voucherHealth.healthy)}
            sublabel={`${data.voucherHealth.total} total · ${data.voucherHealth.expired} expired`}
            color={data.voucherHealth.healthy > 0 ? 'emerald' : 'rose'}
          />
          <MetricTile
            icon={TrendingUp}
            label="Today's revenue"
            value={formatCurrency(data.revenuePulse.todayRevenue, currency)}
            sublabel={`${data.revenuePulse.todayMintCount} vouchers sold`}
            color="emerald"
            trend={data.revenuePulse.revenueTrendPct}
          />
          <MetricTile
            icon={Zap}
            label="Auth activity (1h)"
            value={String(data.activeSessions.lastHour)}
            sublabel="sessions started"
            color="amber"
          />
        </div>

        {/* ─── Revenue sparkline ───────────────────────────────────────── */}
        <div className="border-border rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-foreground text-xs font-medium">
              Revenue · last 7 days
            </span>
            <span className="text-muted-foreground text-xs">
              avg {formatCurrency(data.revenuePulse.avgDailyRevenue, currency)}/day
            </span>
          </div>
          <ResponsiveContainer width="100%" height={100}>
            <AreaChart data={data.revenuePulse.revenueByDay}>
              <defs>
                <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'currentColor' }}
                tickFormatter={(d: string) => d.slice(5)}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'currentColor' }}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${v / 1000}k` : String(v)
                }
                axisLine={false}
                tickLine={false}
                width={30}
              />
              <RechartsTooltip
                contentStyle={{
                  fontSize: 12,
                  borderRadius: 6,
                  border: '1px solid hsl(var(--border))',
                }}
                formatter={(v: number) => formatCurrency(v, currency)}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#059669"
                strokeWidth={2}
                fill="url(#revGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* ─── Voucher health bar ──────────────────────────────────────── */}
        <div className="border-border rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-foreground text-xs font-medium">
              Voucher health
            </span>
            <span className="text-muted-foreground text-xs">
              {data.voucherHealth.total} total vouchers
            </span>
          </div>
          <div className="flex h-6 overflow-hidden rounded-md">
            {data.voucherHealth.healthy > 0 ? (
              <div
                className="bg-emerald-500/70 flex items-center justify-center"
                style={{
                  width: `${(data.voucherHealth.healthy / Math.max(data.voucherHealth.total, 1)) * 100}%`,
                }}
                title={`${data.voucherHealth.healthy} healthy`}
              >
                <span className="text-[10px] font-medium text-white">
                  {data.voucherHealth.healthy} active
                </span>
              </div>
            ) : null}
            {data.voucherHealth.expired > 0 ? (
              <div
                className="bg-rose-500/70 flex items-center justify-center"
                style={{
                  width: `${(data.voucherHealth.expired / Math.max(data.voucherHealth.total, 1)) * 100}%`,
                }}
                title={`${data.voucherHealth.expired} expired`}
              >
                <span className="text-[10px] font-medium text-white">
                  {data.voucherHealth.expired} expired
                </span>
              </div>
            ) : null}
          </div>
          {data.voucherHealth.depletedCredits > 0 ? (
            <p className="text-muted-foreground mt-1.5 text-xs">
              <Coins className="mr-1 inline size-3" />
              {data.voucherHealth.depletedCredits} voucher(s) have depleted prepaid credit
            </p>
          ) : null}
        </div>

        {/* ─── Error indicators ────────────────────────────────────────── */}
        {hasErrors ? (
          <div className="border-amber-500/30 bg-amber-500/5 rounded-md border p-3">
            <div className="mb-2 flex items-center gap-1.5">
              <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />
              <span className="text-foreground text-xs font-medium">
                Attention needed
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {data.errorIndicators.failedOrders > 0 ? (
                <ErrorChip
                  label="Failed orders"
                  value={data.errorIndicators.failedOrders}
                  hint="Payment failures"
                />
              ) : null}
              {data.errorIndicators.pendingOrders > 0 ? (
                <ErrorChip
                  label="Pending orders"
                  value={data.errorIndicators.pendingOrders}
                  hint="Awaiting payment callback"
                />
              ) : null}
              {data.errorIndicators.staleVoucherEntries > 0 ? (
                <ErrorChip
                  label="Expired vouchers in radcheck"
                  value={data.errorIndicators.staleVoucherEntries}
                  hint="Cleanup candidates"
                />
              ) : null}
            </div>
          </div>
        ) : null}

        {/* ─── RADIUS table sizes ──────────────────────────────────────── */}
        <div className="border-border rounded-md border p-3">
          <div className="mb-2 flex items-center gap-1.5">
            <Database className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="text-foreground text-xs font-medium">
              RADIUS data store sizes
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            <TableSizeTile label="radcheck" value={data.tableSizes.radCheck} />
            <TableSizeTile label="radusergroup" value={data.tableSizes.radUserGroup} />
            <TableSizeTile label="radgroupreply" value={data.tableSizes.radGroupReply} />
            <TableSizeTile label="radgroupcheck" value={data.tableSizes.radGroupCheck} />
            <TableSizeTile label="radacct" value={data.tableSizes.radAcct} />
            <TableSizeTile label="nas IPs" value={data.tableSizes.nasIps} />
            <TableSizeTile label="user credits" value={data.tableSizes.userCredits} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function MetricTile({
  icon: Icon,
  label,
  value,
  sublabel,
  color,
  trend,
}: {
  icon: React.ElementType
  label: string
  value: string
  sublabel: string
  color: 'emerald' | 'amber' | 'rose'
  trend?: number
}) {
  const colorClasses = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
  }
  return (
    <div className="bg-muted/40 rounded-lg p-3">
      <div className="flex items-center justify-between">
        <Icon className={`size-3.5 ${colorClasses[color]}`} />
        {trend !== undefined && trend !== 0 ? (
          <span
            className={`flex items-center gap-0.5 text-[10px] font-medium ${
              trend > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {trend > 0 ? <ArrowUp className="size-2.5" /> : <ArrowDown className="size-2.5" />}
            {Math.abs(trend)}%
          </span>
        ) : null}
      </div>
      <p className="text-foreground mt-1.5 text-lg font-bold tabular-nums">{value}</p>
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className="text-muted-foreground mt-0.5 text-xs">{sublabel}</p>
    </div>
  )
}

function ErrorChip({
  label,
  value,
  hint,
}: {
  label: string
  value: number
  hint: string
}) {
  return (
    <div className="flex items-center justify-between rounded-md bg-amber-500/10 px-2.5 py-1.5">
      <div className="flex flex-col">
        <span className="text-foreground text-xs font-medium">{label}</span>
        <span className="text-muted-foreground text-[10px]">{hint}</span>
      </div>
      <span className="text-amber-600 dark:text-amber-400 text-sm font-bold tabular-nums">
        {value}
      </span>
    </div>
  )
}

function TableSizeTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-muted/40 rounded-md p-2 text-center">
      <p className="text-foreground text-sm font-bold tabular-nums">{value}</p>
      <p className="text-muted-foreground font-mono text-[9px]">{label}</p>
    </div>
  )
}
