import { NextRequest, NextResponse } from 'next/server'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// GET /api/payments?tenant=<slug> — list completed/refunded payments
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })

  const payments = await result.db.payment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return NextResponse.json({
    payments: payments.map((p) => ({
      id: p.id,
      transactionId: p.transactionId,
      phone: p.phone,
      voucher: p.voucher,
      amountUgx: p.amountUgx,
      status: p.status,
      provider: p.provider,
      createdAt: p.createdAt,
    })),
  })
}
