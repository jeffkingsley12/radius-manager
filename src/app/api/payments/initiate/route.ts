import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { getProvider } from '@/lib/providers'
import '@/lib/providers/all' // register providers

const initiateSchema = z.object({
  tenant: z.string(),
  planId: z.string(),
  phone: z.string().min(8).max(20),
  provider: z.enum(['mtn', 'airtel']).default('mtn'),
})

// POST /api/payments/initiate — customer starts a payment.
// Creates a pending order, calls provider.initiatePayment (STK push in prod,
// sandbox log here). The provider will later call /payments/callback.
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = initiateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenant: slug, planId, phone, provider: providerName } = parsed.data

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  const { tenant, db: tenantDb } = result

  const plan = await tenantDb.plan.findUnique({ where: { id: planId } })
  if (!plan || !plan.active) {
    return NextResponse.json({ error: 'Plan not available' }, { status: 400 })
  }

  const transactionId = `${providerName}-${randomUUID()}`
  await tenantDb.order.create({
    data: {
      transactionId,
      phone,
      planId: plan.id,
      radiusGroup: plan.radiusGroup,
      status: 'pending',
      provider: providerName,
      amountUgx: plan.priceUgx,
    },
  })

  const provider = getProvider(providerName)
  await provider.initiatePayment({
    phone,
    amountUgx: plan.priceUgx,
    transactionId,
    planName: plan.name,
    tenantSlug: slug,
  })

  return NextResponse.json({
    transactionId,
    status: 'pending',
    amountUgx: plan.priceUgx,
    tenant: tenant.slug,
  })
}
