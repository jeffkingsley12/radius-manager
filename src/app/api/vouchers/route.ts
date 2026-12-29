import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/vouchers?tenant=<slug> — list vouchers issued by this tenant.
// Vouchers live in the shared RADIUS tables (radcheck + radusergroup); we
// join against the tenant's billing DB (orders) for purchase context.
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  const { tenant, db: tenantDb } = result

  // Voucher = completed order with a voucher code set
  const orders = await tenantDb.order.findMany({
    where: { voucher: { not: null }, status: 'completed' },
    orderBy: { completedAt: 'desc' },
    take: 100,
    include: { plan: true },
  })

  const usernames = orders.map((o) => o.voucher!.replace(/-/g, ''))
  const radChecks = await db.radCheck.findMany({
    where: { tenantId: tenant.id, username: { in: usernames } },
    select: { username: true, attribute: true, value: true },
  })

  // Build a map of username → { password, expiration }
  const radMap = new Map<string, { password?: string; expiration?: string }>()
  for (const r of radChecks) {
    const entry = radMap.get(r.username) ?? {}
    if (r.attribute === 'Cleartext-Password') entry.password = r.value
    if (r.attribute === 'Expiration') entry.expiration = r.value
    radMap.set(r.username, entry)
  }

  return NextResponse.json({
    vouchers: orders.map((o) => ({
      id: o.id,
      code: o.voucher,
      phone: o.phone,
      planName: o.plan.name,
      radiusGroup: o.radiusGroup,
      provider: o.provider,
      amountUgx: o.amountUgx,
      purchasedAt: o.completedAt,
      expiration: radMap.get(o.voucher!.replace(/-/g, ''))?.expiration,
    })),
  })
}
