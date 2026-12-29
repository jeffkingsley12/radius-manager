import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/monitoring?tenant=<slug>
// Derived operational health metrics computed from our existing data:
//   - Active sessions (radacct rows where acctStopTime IS NULL)
//   - Auth activity (radacct rows started in last 1h / 24h)
//   - Voucher health (active vs expired vs depleted credits)
//   - Revenue pulse (today's mints vs 7-day average)
//   - RADIUS table sizes (growth tracking)
//   - Error indicators (failed payments, stale radcheck entries)
//
// In production, these would be supplemented by real FreeRADIUS status-server
// stats (access requests, accepts, rejects, queue lengths). See the
// "Monitoring & status server" section in the operational reference.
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

  const now = new Date()
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  // ─── Active sessions ────────────────────────────────────────────────────
  const activeSessions = await db.radAcct.count({
    where: { tenantId: tenant.id, acctStopTime: null },
  })
  const sessionsLastHour = await db.radAcct.count({
    where: { tenantId: tenant.id, acctStartTime: { gte: oneHourAgo } },
  })
  const sessionsLast24h = await db.radAcct.count({
    where: { tenantId: tenant.id, acctStartTime: { gte: twentyFourHoursAgo } },
  })

  // ─── Voucher health ─────────────────────────────────────────────────────
  const totalRadCheckUsers = await db.radCheck.count({
    where: { tenantId: tenant.id, attribute: 'Cleartext-Password' },
  })
  const allExpirations = await db.radCheck.findMany({
    where: { tenantId: tenant.id, attribute: 'Expiration' },
    select: { value: true },
  })
  const expiredCount = allExpirations.filter((e) => {
    const exp = new Date(e.value)
    return !isNaN(exp.getTime()) && exp.getTime() < now.getTime()
  }).length
  const depletedCredits = await db.userCredit.count({
    where: { tenantId: tenant.id, creditSeconds: { lte: 0 } },
  })
  const healthyVouchers = totalRadCheckUsers - expiredCount

  // ─── Revenue pulse ──────────────────────────────────────────────────────
  const todayPayments = await tenantDb.payment.findMany({
    where: { status: 'completed', createdAt: { gte: startOfToday } },
    select: { amountUgx: true },
  })
  const todayRevenue = todayPayments.reduce((s, p) => s + p.amountUgx, 0)
  const todayMintCount = todayPayments.length

  const last7DaysPayments = await tenantDb.payment.findMany({
    where: { status: 'completed', createdAt: { gte: sevenDaysAgo, lt: startOfToday } },
    select: { amountUgx: true },
  })
  const last7Revenue = last7DaysPayments.reduce((s, p) => s + p.amountUgx, 0)
  const avgDailyRevenue = Math.round(last7Revenue / 7)
  const revenueTrendPct =
    avgDailyRevenue > 0
      ? Math.round(((todayRevenue - avgDailyRevenue) / avgDailyRevenue) * 100)
      : todayRevenue > 0 ? 100 : 0

  const sevenDayPayments = await tenantDb.payment.findMany({
    where: { status: 'completed', createdAt: { gte: sevenDaysAgo } },
    select: { amountUgx: true, createdAt: true },
  })
  const revenueByDay: { date: string; revenue: number; count: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)
    const dayData = sevenDayPayments.filter(
      (p) => p.createdAt >= dayStart && p.createdAt < dayEnd,
    )
    revenueByDay.push({
      date: dayStart.toISOString().slice(0, 10),
      revenue: dayData.reduce((s, p) => s + p.amountUgx, 0),
      count: dayData.length,
    })
  }

  // ─── RADIUS table sizes ─────────────────────────────────────────────────
  const [radCheckCount, radUserGroupCount, radGroupReplyCount, radGroupCheckCount, radAcctCount, nasCount, creditCount] =
    await Promise.all([
      db.radCheck.count({ where: { tenantId: tenant.id } }),
      db.radUserGroup.count({ where: { tenantId: tenant.id } }),
      db.radGroupReply.count({ where: { tenantId: tenant.id } }),
      db.radGroupCheck.count({ where: { tenantId: tenant.id } }),
      db.radAcct.count({ where: { tenantId: tenant.id } }),
      db.nasIp.count({ where: { tenantId: tenant.id } }),
      db.userCredit.count({ where: { tenantId: tenant.id } }),
    ])

  // ─── Error indicators ───────────────────────────────────────────────────
  const failedOrders = await tenantDb.order.count({ where: { status: 'failed' } })
  const pendingOrders = await tenantDb.order.count({ where: { status: 'pending' } })
  const staleVoucherEntries = expiredCount

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    timestamp: now.toISOString(),
    activeSessions: { current: activeSessions, lastHour: sessionsLastHour, last24h: sessionsLast24h },
    voucherHealth: { total: totalRadCheckUsers, healthy: healthyVouchers, expired: expiredCount, depletedCredits },
    revenuePulse: { todayRevenue, todayMintCount, avgDailyRevenue, revenueTrendPct, revenueByDay },
    tableSizes: { radCheck: radCheckCount, radUserGroup: radUserGroupCount, radGroupReply: radGroupReplyCount, radGroupCheck: radGroupCheckCount, radAcct: radAcctCount, nasIps: nasCount, userCredits: creditCount },
    errorIndicators: { failedOrders, staleVoucherEntries, pendingOrders },
    statusServer: {
      reachable: false,
      note: 'FreeRADIUS status server not reachable. Runtime stats (access requests, accepts, rejects, queue lengths) require FreeRADIUS running with the status virtual server enabled. See the operational reference for setup instructions.',
    },
  })
}
