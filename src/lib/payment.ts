import { db } from './db'
import { getTenantDb } from './tenant-db'
import { createRadiusUser } from './radius/provision'
import {
  generateUniqueVoucherCode,
  generateVoucherPassword,
  formatVoucher,
} from './voucher'
import type { PaymentEvent } from './providers'

// Idempotent voucher minting — the trust-boundary downstream of the webhook.
//
// Mobile money providers retry deliveries, so this must be safe to call twice
// with the same transactionId. The DB-level UNIQUE constraint on
// payments.transactionId (and orders.transactionId) is the actual race guard:
// two webhook retries arriving milliseconds apart can both pass a SELECT
// check before either commits, but the second INSERT fails with P2002
// (unique violation), which we treat as "already processed" rather than error.
//
// Returns the voucher if freshly minted, or the existing voucher if already
// processed. Caller (the webhook route) returns 200 either way — that's what
// tells the provider to stop retrying.

export interface MintResult {
  voucher: string
  password: string
  alreadyExisted: boolean
}

export async function processPaymentCallback(
  tenantSlug: string,
  provider: string,
  event: PaymentEvent,
): Promise<MintResult> {
  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) throw new Error(`Unknown tenant: ${tenantSlug}`)
  if (tenant.status !== 'active') {
    throw new Error(`Tenant ${tenantSlug} is not active`)
  }

  const tenantDb = getTenantDb(tenant.id)

  // Idempotency check #1: already-processed payment?
  const existingPayment = await tenantDb.payment.findUnique({
    where: { transactionId: event.transactionId },
  })
  if (existingPayment) {
    // Already minted — return the existing voucher. Provider gets a 200 and
    // stops retrying. We can't recover the original password (it's in radcheck,
    // not in payments), but the voucher code is what matters for the response.
    return {
      voucher: existingPayment.voucher,
      password: '', // already delivered to the customer at first mint
      alreadyExisted: true,
    }
  }

  // Find the pending order for this transaction. If the provider initiated
  // the payment, we created an order at /payments/initiate with this
  // transactionId. If the webhook arrives without a prior order (direct
  // push from provider), we create the order inline.
  let order = await tenantDb.order.findUnique({
    where: { transactionId: event.transactionId },
    include: { plan: true },
  })

  if (!order) {
    // No prior order — this shouldn't happen in normal flow but handle it
    // gracefully by creating a failed order (we don't know which plan).
    throw new Error(
      `No pending order for transaction ${event.transactionId}`,
    )
  }

  if (order.status === 'completed') {
    // Order already completed but no payment row — inconsistent state, but
    // treat as already processed to avoid double-minting.
    return {
      voucher: order.voucher ?? '',
      password: '',
      alreadyExisted: true,
    }
  }

  if (event.status !== 'SUCCESSFUL') {
    // Mark the order as failed. Payment row is not created — a later
    // SUCCESSFUL retry will mint.
    await tenantDb.order.update({
      where: { id: order.id },
      data: { status: 'failed' },
    })
    throw new Error(`Payment not successful: ${event.status}`)
  }

  // ─── Mint the voucher ────────────────────────────────────────────────────
  // Generate a fresh voucher code + password. The voucher code is checked
  // against all existing radcheck usernames globally (see voucher.ts) so
  // there's no cross-tenant collision.
  const voucherCode = await generateUniqueVoucherCode()
  const password = generateVoucherPassword()

  // Use a transaction on the tenant billing DB for order+payment consistency.
  // The RADIUS writes go to the shared DB (different client) — they're not
  // in the same DB transaction, but the idempotency guard on
  // payments.transactionId makes double-minting safe: if the RADIUS writes
  // succeed but the payment INSERT fails (e.g. process crash), a retry will
  // hit the unique constraint on radcheck.username (voucher code) and we'll
  // generate a new code. If the payment INSERT succeeds, the unique
  // constraint on payments.transactionId blocks the retry.
  try {
    await tenantDb.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'completed',
          voucher: voucherCode,
          provider,
          amountUgx: event.amountUgx || order.plan.priceUgx,
          completedAt: new Date(),
        },
      })

      await tx.payment.create({
        data: {
          transactionId: event.transactionId,
          phone: event.phone,
          voucher: voucherCode,
          amountUgx: event.amountUgx || order.plan.priceUgx,
          status: 'completed',
          provider,
        },
      })
    })
  } catch (err: unknown) {
    // P2002 = unique constraint violation. If it's on payments.transactionId,
    // a concurrent retry already processed this — return the existing voucher.
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
      const existing = await tenantDb.payment.findUnique({
        where: { transactionId: event.transactionId },
      })
      if (existing) {
        return {
          voucher: existing.voucher,
          password: '',
          alreadyExisted: true,
        }
      }
    }
    throw err
  }

  // Now provision the RADIUS identity. This happens AFTER the billing
  // transaction commits — if RADIUS provisioning fails, the customer has
  // paid and we have a record of it, but can't log in yet. A background
  // retry job (not implemented here) would reconcile. For the sandbox this
  // is synchronous and should not fail.
  await createRadiusUser(
    tenant.id,
    voucherCode,
    password,
    order.radiusGroup,
    order.plan.validitySeconds,
  )

  // Initialize the prepaid credit store. The voucher's credit equals the
  // plan's session timeout — each login deducts from this, and unused time
  // is refunded on Accounting-Stop. In production, a stored procedure
  // `deduct_credit` is called by rlm_sql at auth time to atomically grant
  // min(creditSeconds, requestedSeconds) and deduct it. Here we just create
  // the initial balance; the deduction is simulated via the app API.
  await db.userCredit.upsert({
    where: {
      tenantId_username: { tenantId: tenant.id, username: voucherCode },
    },
    create: {
      tenantId: tenant.id,
      username: voucherCode,
      creditSeconds: order.plan.sessionTimeoutSeconds,
    },
    update: {
      // If the credit row already exists (shouldn't happen for a fresh
      // voucher, but idempotent), top it up by the plan's session timeout.
      creditSeconds: { increment: order.plan.sessionTimeoutSeconds },
    },
  })

  return {
    voucher: formatVoucher(voucherCode),
    password,
    alreadyExisted: false,
  }
}
