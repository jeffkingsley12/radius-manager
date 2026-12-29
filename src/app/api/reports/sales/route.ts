import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/reports/sales?tenant=<slug>&from=<ISO>&to=<ISO>
//
// Sales report for a tenant. Pulls from the per-tenant billing DB (orders +
// payments) and returns:
//  - Totals: revenue, voucher count, avg order value, by provider
//  - Revenue by day (chart data)
//  - Revenue by plan (table data)
//  - Revenue by provider (MTN vs Airtel)
//  - Top selling plans
//  - Comparison to previous period (trend %)
//
// Default range: last 30 days. Custom range via ?from= and ?to= (ISO strings).

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }
  const { tenant, db: tenantDb } = result

  // Parse date range — default to last 30 days
  const now = new Date()
  const to = req.nextUrl.searchParams.get('to')
    ? new Date(req.nextUrl.searchParams.get('to')!)
    : now
  const from = req.nextUrl.searchParams.get('from')
    ? new Date(req.nextUrl.searchParams.get('from')!)
    : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  // Previous period (same length, shifted back) for trend comparison
  const periodLength = to.getTime() - from.getTime()
  const prevFrom = new Date(from.getTime() - periodLength)
  const prevTo = new Date(from.getTime())

  // Fetch completed payments in the current period
  const payments = await tenantDb.payment.findMany({
    where: {
      status: 'completed',
      createdAt: { gte: from, lte: to },
    },
    select: {
      amountUgx: true,
      provider: true,
      voucher: true,
      createdAt: true,
      transactionId: true,
      phone: true,
    },
    orderBy: { createdAt: 'asc' },
  })

  // Fetch completed orders (to join plan info)
  const orders = await tenantDb.order.findMany({
    where: {
      status: 'completed',
      completedAt: { gte: from, lte: to },
    },
    select: {
      voucher: true,
      amountUgx: true,
      provider: true,
      planId: true,
      plan: { select: { id: true, name: true, radiusGroup: true } },
      completedAt: true,
    },
  })

  // Previous period payments for trend
  const prevPayments = await tenantDb.payment.findMany({
    where: {
      status: 'completed',
      createdAt: { gte: prevFrom, lte: prevTo },
    },
    select: { amountUgx: true },
  })

  // ─── Totals ──────────────────────────────────────────────────────────────
  const totalRevenue = payments.reduce((s, p) => s + p.amountUgx, 0)
  const voucherCount = payments.length
  const avgOrderValue = voucherCount > 0 ? Math.round(totalRevenue / voucherCount) : 0

  const prevRevenue = prevPayments.reduce((s, p) => s + p.amountUgx, 0)
  const revenueTrendPct =
    prevRevenue > 0
      ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100)
      : totalRevenue > 0
        ? 100
        : 0

  // ─── By provider ─────────────────────────────────────────────────────────
  const byProvider = new Map<string, { revenue: number; count: number }>()
  for (const p of payments) {
    const provider = p.provider ?? 'unknown'
    const e = byProvider.get(provider) ?? { revenue: 0, count: 0 }
    e.revenue += p.amountUgx
    e.count += 1
    byProvider.set(provider, e)
  }

  // ─── By plan ─────────────────────────────────────────────────────────────
  const byPlan = new Map<
    string,
    { planName: string; radiusGroup: string; revenue: number; count: number }
  >()
  for (const o of orders) {
    const key = o.plan?.id ?? 'unknown'
    const e = byPlan.get(key) ?? {
      planName: o.plan?.name ?? 'Unknown',
      radiusGroup: o.radiusGroup,
      revenue: 0,
      count: 0,
    }
    e.revenue += o.amountUgx ?? 0
    e.count += 1
    byPlan.set(key, e)
  }
  const byPlanList = Array.from(byProvider.values()).length
    ? Array.from(byPlan.entries())
        .map(([id, v]) => ({ id, ...v }))
        .sort((a, b) => b.revenue - a.revenue)
    : []

  // ─── By day (chart data) ─────────────────────────────────────────────────
  const byDay = new Map<string, { revenue: number; count: number }>()
  // Initialize all days in range with zero so the chart has no gaps
  const dayMs = 24 * 60 * 60 * 1000
  for (let t = from.getTime(); t <= to.getTime(); t += dayMs) {
    const dayKey = new Date(t).toISOString().slice(0, 10)
    byDay.set(dayKey, { revenue: 0, count: 0 })
  }
  for (const p of payments) {
    const dayKey = p.createdAt.toISOString().slice(0, 10)
    const e = byDay.get(dayKey) ?? { revenue: 0, count: 0 }
    e.revenue += p.amountUgx
    e.count += 1
    byDay.set(dayKey, e)
  }

  // ─── Recent transactions (last 20) ───────────────────────────────────────
  const recent = payments.slice(-20).reverse().map((p) => ({
    transactionId: p.transactionId,
    phone: p.phone,
    voucher: p.voucher,
    amountUgx: p.amountUgx,
    provider: p.provider,
    date: p.createdAt,
  }))

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    range: { from: from.toISOString(), to: to.toISOString() },
    summary: {
      totalRevenue,
      voucherCount,
      avgOrderValue,
      prevRevenue,
      revenueTrendPct,
    },
    byProvider: Array.from(byProvider.entries()).map(([provider, v]) => ({
      provider,
      revenue: v.revenue,
      count: v.count,
    })),
    byPlan: byPlanList,
    revenueByDay: Array.from(byDay.entries()).map(([date, v]) => ({
      date,
      revenue: v.revenue,
      count: v.count,
    })),
    topPlans: byPlanList.slice(0, 5),
    recent,
  })
}
