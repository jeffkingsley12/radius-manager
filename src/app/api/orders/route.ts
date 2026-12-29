import { NextRequest, NextResponse } from 'next/server'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/orders?tenant=<slug> — list orders for a tenant (most recent first)
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })

  const orders = await result.db.order.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { plan: true },
  })

  return NextResponse.json({
    orders: orders.map((o) => ({
      id: o.id,
      transactionId: o.transactionId,
      phone: o.phone,
      planName: o.plan.name,
      radiusGroup: o.radiusGroup,
      status: o.status,
      voucher: o.voucher,
      provider: o.provider,
      amountUgx: o.amountUgx,
      createdAt: o.createdAt,
      completedAt: o.completedAt,
    })),
  })
}
