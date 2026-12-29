import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createHmac } from 'node:crypto'
import { processPaymentCallback } from '@/lib/payment'
import { getTenantDbBySlug } from '@/lib/tenant-db'

// POST /api/payments/simulate — demo-only helper that triggers the full
// idempotent minting path for a pending order, without requiring real mobile
// money. Constructs a properly-signed webhook event and feeds it through the
// same processPaymentCallback() that the real callback route uses, so the
// code path exercised is identical.
//
// Body: { transactionId, status?: 'SUCCESSFUL' | 'FAILED' }
// The transactionId must correspond to a pending order created via
// /payments/initiate.

const simulateSchema = z.object({
  transactionId: z.string(),
  status: z.enum(['SUCCESSFUL', 'FAILED', 'PENDING']).default('SUCCESSFUL'),
})

export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = simulateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 })
  }
  const { transactionId, status } = parsed.data

  // Figure out which tenant + provider this order belongs to. The
  // transactionId is prefixed with the provider name at initiation
  // (e.g. "mtn-<uuid>").
  const providerName = transactionId.split('-')[0] as 'mtn' | 'airtel'
  if (!['mtn', 'airtel'].includes(providerName)) {
    return NextResponse.json({ error: 'Cannot infer provider from transactionId' }, { status: 400 })
  }

  // Find the order across tenants. We don't know which tenant this belongs
  // to from the transactionId alone — in practice the callback URL embeds
  // the tenant slug. Here we search each tenant's billing DB.
  const { db: shared } = await import('@/lib/db')
  const tenants = await shared.tenant.findMany()

  let foundSlug: string | null = null
  let phone = ''
  let amountUgx = 0
  for (const t of tenants) {
    const result = await getTenantDbBySlug(t.slug)
    if (!result) continue
    const order = await result.db.order.findUnique({
      where: { transactionId },
      include: { plan: true },
    })
    if (order) {
      foundSlug = t.slug
      phone = order.phone
      amountUgx = order.amountUgx ?? order.plan.priceUgx
      break
    }
  }

  if (!foundSlug) {
    return NextResponse.json({ error: 'No order found for transactionId' }, { status: 404 })
  }

  // Build a signed webhook body matching the provider's expected shape.
  const sharedSecret = process.env.WEBHOOK_SECRET ?? 'dev-webhook-shared-secret'
  const eventBody =
    providerName === 'mtn'
      ? JSON.stringify({
          financialTransactionId: transactionId.replace(/^(mtn|airtel)-/, ''),
          amount: String(amountUgx),
          currency: 'UGX',
          status,
          payer: { partyIdType: 'MSISDN', partyId: phone },
        })
      : JSON.stringify({
          transaction_id: transactionId.replace(/^(mtn|airtel)-/, ''),
          amount: String(amountUgx),
          currency: 'UGX',
          status,
          customer: { msisdn: phone },
        })

  const signature = createHmac('sha256', sharedSecret).update(eventBody).digest('hex')

  // Verify via the provider to exercise the same verification path
  const { getProvider } = await import('@/lib/providers')
  await import('@/lib/providers/all')
  const provider = getProvider(providerName)
  const headers = new Headers({
    'content-type': 'application/json',
    ...(providerName === 'mtn'
      ? { 'x-mtn-signature': signature }
      : { signature }),
  })

  const event = provider.verifyWebhook(headers, eventBody)

  const result = await processPaymentCallback(foundSlug, providerName, event)

  return NextResponse.json({
    status: 'ok',
    transactionId,
    voucher: result.voucher,
    password: result.password || undefined,
    alreadyProcessed: result.alreadyExisted,
    tenant: foundSlug,
  })
}
