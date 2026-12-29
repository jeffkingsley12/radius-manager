import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { verifyToken, extractToken } from '@/lib/auth'
import { generateUniqueVoucherCode, generateVoucherPassword } from '@/lib/voucher'
import { createRadiusUser } from '@/lib/radius/provision'

// POST /api/vouchers/manual
//
// Manually generates a voucher WITHOUT requiring a payment. Used by:
//   - Operators (from the operator portal) to give free vouchers to customers
//   - Agents (from the agent portal) — but agents use /api/agent/sell instead
//     which debits their float. This endpoint is for operator-only free vouchers.
//
// Auth: requires a valid operator session (hotspot-session cookie).
// Body: { tenantSlug, planId, customerPhone?, count?, notes? }
//
// The voucher is created with:
//   - Order (status: completed, provider: manual, amountUgx: 0)
//   - Payment (status: completed, provider: manual, amountUgx: 0)
//   - RADIUS user (radcheck + radusergroup)
//
// Supports bulk generation via count (1-100).

const manualSchema = z.object({
  tenantSlug: z.string(),
  planId: z.string().min(1),
  customerPhone: z.string().min(8).optional(),
  count: z.number().int().min(1).max(100).default(1),
  notes: z.string().max(500).optional(),
})

export async function POST(req: NextRequest) {
  // Verify operator session
  const token = extractToken(req)
  if (!token) {
    return NextResponse.json({ error: 'No session' }, { status: 401 })
  }
  const payload = verifyToken(token)
  if (!payload || payload.type !== 'tenant') {
    return NextResponse.json({ error: 'Operator access required' }, { status: 403 })
  }

  const body = await req.json()
  const parsed = manualSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const { tenantSlug, planId, customerPhone, count, notes } = parsed.data

  const result = await getTenantDbBySlug(tenantSlug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }
  const { tenant, db: tenantDb } = result

  // Fetch the plan
  const plan = await tenantDb.plan.findUnique({ where: { id: planId } })
  if (!plan || !plan.active) {
    return NextResponse.json({ error: 'Plan not found or inactive' }, { status: 404 })
  }

  // Generate vouchers
  const vouchers: Array<{ code: string; password: string; planName: string }> = []

  for (let i = 0; i < count; i++) {
    const voucherCode = await generateUniqueVoucherCode()
    const voucherPassword = generateVoucherPassword()

    // Create order + payment (both marked as manual/complimentary)
    await tenantDb.$transaction(async (tx) => {
      const transactionId = `manual-${tenant.id}-${Date.now()}-${i}`

      const order = await tx.order.create({
        data: {
          transactionId,
          phone: customerPhone || 'manual',
          planId: plan.id,
          radiusGroup: plan.radiusGroup,
          status: 'completed',
          voucher: voucherCode,
          provider: 'manual',
          amountUgx: 0, // complimentary — no charge
          completedAt: new Date(),
        },
      })

      await tx.payment.create({
        data: {
          transactionId: `manual-pay-${tenant.id}-${Date.now()}-${i}`,
          phone: customerPhone || 'manual',
          voucher: voucherCode,
          amountUgx: 0,
          status: 'completed',
          provider: 'manual',
        },
      })

      return order
    })

    // Provision RADIUS user
    try {
      await createRadiusUser(
        tenant.id,
        voucherCode,
        voucherPassword,
        plan.radiusGroup,
        plan.validitySeconds,
      )
    } catch (err) {
      console.error(`[vouchers/manual] RADIUS provisioning failed for ${voucherCode}:`, err)
    }

    vouchers.push({
      code: voucherCode,
      password: voucherPassword,
      planName: plan.name,
    })
  }

  return NextResponse.json({
    ok: true,
    count: vouchers.length,
    vouchers,
    message:
      count === 1
        ? `Voucher generated: ${vouchers[0].code} (${plan.name})`
        : `${count} vouchers generated (${plan.name})`,
  })
}
