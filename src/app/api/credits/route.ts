import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/credits?tenant=<slug>
// Returns all prepaid credit balances for a tenant. Joins with the tenant's
// billing DB (orders) to show plan context per voucher.
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const credits = await db.userCredit.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: 'desc' },
  })

  // Fetch order info for each voucher from the tenant billing DB
  const { getTenantDb } = await import('@/lib/tenant-db')
  const tenantDb = getTenantDb(tenant.id)
  const vouchers = credits.map((c) => c.username)
  const orders = await tenantDb.order.findMany({
    where: { voucher: { in: vouchers } },
    select: { voucher: true, phone: true, planId: true, plan: { select: { name: true } } },
  })
  const orderMap = new Map(orders.map((o) => [o.voucher, o]))

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    credits: credits.map((c) => {
      const order = orderMap.get(c.username)
      return {
        id: c.id,
        username: c.username,
        creditSeconds: c.creditSeconds,
        totalGrantedSeconds: c.totalGrantedSeconds,
        totalUsedSeconds: c.totalUsedSeconds,
        lastGrantedAt: c.lastGrantedAt,
        lastUsedAt: c.lastUsedAt,
        createdAt: c.createdAt,
        phone: order?.phone ?? null,
        planName: order?.plan?.name ?? null,
      }
    }),
    summary: {
      totalCredits: credits.length,
      totalCreditSeconds: credits.reduce((s, c) => s + c.creditSeconds, 0),
      totalGrantedSeconds: credits.reduce((s, c) => s + c.totalGrantedSeconds, 0),
      totalUsedSeconds: credits.reduce((s, c) => s + c.totalUsedSeconds, 0),
    },
  })
}
