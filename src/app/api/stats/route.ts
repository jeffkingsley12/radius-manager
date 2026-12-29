import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/stats?tenant=<slug> — dashboard overview numbers for a tenant.
// Revenue = sum of completed payments. Active vouchers = completed orders
// whose RADIUS identity still exists.
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  const { tenant, db: tenantDb } = result

  const [completedOrders, pendingOrders, failedOrders, payments, plans, radChecks, radAcct] = await Promise.all([
    tenantDb.order.count({ where: { status: 'completed' } }),
    tenantDb.order.count({ where: { status: 'pending' } }),
    tenantDb.order.count({ where: { status: 'failed' } }),
    tenantDb.payment.findMany({ where: { status: 'completed' }, select: { amountUgx: true, createdAt: true } }),
    tenantDb.plan.count({ where: { active: true } }),
    db.radCheck.count({ where: { tenantId: tenant.id, attribute: 'Cleartext-Password' } }),
    db.radAcct.count({ where: { tenantId: tenant.id } }),
  ])

  const totalRevenueUgx = payments.reduce((s, p) => s + p.amountUgx, 0)

  // Revenue last 7 days (bucketed by day)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const recentPayments = payments.filter((p) => p.createdAt >= sevenDaysAgo)
  const revenueByDay: { date: string; revenue: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)
    const rev = recentPayments
      .filter((p) => p.createdAt >= dayStart && p.createdAt < dayEnd)
      .reduce((s, p) => s + p.amountUgx, 0)
    revenueByDay.push({
      date: dayStart.toISOString().slice(0, 10),
      revenue: rev,
    })
  }

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    totalRevenueUgx,
    completedOrders,
    pendingOrders,
    failedOrders,
    activeVouchers: radChecks,
    activePlans: plans,
    accountingRecords: radAcct,
    revenueByDay,
  })
}
