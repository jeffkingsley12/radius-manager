import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { verifyToken, extractToken } from '@/lib/auth'
import { generateUniqueVoucherCode, generateVoucherPassword } from '@/lib/voucher'
import { createRadiusUser } from '@/lib/radius/provision'

const sellSchema = z.object({
  planId: z.string().min(1),
  customerPhone: z.string().min(8).optional(),
})

export async function POST(req: NextRequest) {
  const token = extractToken(req, 'agent-session')
  if (!token) return NextResponse.json({ error: 'No session' }, { status: 401 })
  const payload = verifyToken(token)
  if (!payload || payload.type !== 'agent') {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 })
  }

  const result = await getTenantDbBySlug(payload.slug!)
  if (!result) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  const { tenant, db: tenantDb } = result

  const body = await req.json()
  const parsed = sellSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const { planId, customerPhone } = parsed.data

  const plan = await tenantDb.plan.findUnique({ where: { id: planId } })
  if (!plan || !plan.active) {
    return NextResponse.json({ error: 'Plan not found or inactive' }, { status: 404 })
  }

  const agent = await tenantDb.agent.findUnique({ where: { id: payload.agentId! } })
  if (!agent) return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  if (agent.status !== 'active') {
    return NextResponse.json({ error: 'Agent account is suspended' }, { status: 403 })
  }

  const retailPrice = plan.priceUgx
  const wholesalePrice = Math.round(retailPrice * (1 - agent.commissionRate))
  const commission = retailPrice - wholesalePrice
  const commissionRate = agent.commissionRate // historical snapshot

  if (agent.floatBalance < wholesalePrice) {
    return NextResponse.json({
      error: `Insufficient float. Need ${wholesalePrice} USh, have ${agent.floatBalance} USh.`,
      required: wholesalePrice, balance: agent.floatBalance,
      shortfall: wholesalePrice - agent.floatBalance,
    }, { status: 409 })
  }

  const voucherCode = await generateUniqueVoucherCode()
  const voucherPassword = generateVoucherPassword()

  try {
    await tenantDb.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          transactionId: `agent-${agent.id}-${Date.now()}`,
          phone: customerPhone || agent.phone,
          planId: plan.id, radiusGroup: plan.radiusGroup,
          status: 'completed', voucher: voucherCode,
          provider: 'agent', amountUgx: wholesalePrice, completedAt: new Date(),
        },
      })

      await tx.payment.create({
        data: {
          transactionId: `agent-pay-${agent.id}-${Date.now()}`,
          phone: agent.phone, voucher: voucherCode,
          amountUgx: wholesalePrice, status: 'completed', provider: 'agent_float',
        },
      })

      // AgentSale with historical commission snapshot
      await tx.agentSale.create({
        data: {
          agentId: agent.id, orderId: order.id, voucherCode,
          retailPrice, wholesalePrice, commissionRate, commission,
        },
      })

      // Ledger: SALE (debit float)
      await tx.agentLedger.create({
        data: {
          agentId: agent.id, type: 'SALE', amount: -wholesalePrice,
          reference: order.id, createdBy: agent.name,
          notes: `Voucher ${voucherCode} (${plan.name})`,
        },
      })

      // Ledger: COMMISSION (record for audit, doesn't affect float)
      await tx.agentLedger.create({
        data: {
          agentId: agent.id, type: 'COMMISSION', amount: 0,
          reference: order.id, createdBy: 'system',
          notes: `Commission: ${commission} USh (${(commissionRate * 100).toFixed(0)}% of ${retailPrice})`,
        },
      })

      await tx.agent.update({
        where: { id: agent.id },
        data: {
          floatBalance: { decrement: wholesalePrice },
          totalSales: { increment: 1 },
          totalCommission: { increment: commission },
        },
      })
    })
  } catch {
    return NextResponse.json({ error: 'Failed to process sale.' }, { status: 500 })
  }

  // Provision RADIUS user (outside tenant DB transaction)
  try {
    await createRadiusUser(tenant.id, voucherCode, voucherPassword, plan.radiusGroup, plan.validitySeconds)
  } catch (err) {
    console.error('[agent/sell] RADIUS provisioning failed:', err)
  }

  const updatedAgent = await tenantDb.agent.findUnique({
    where: { id: agent.id },
    select: { floatBalance: true, totalSales: true, totalCommission: true },
  })

  return NextResponse.json({
    ok: true,
    voucher: { code: voucherCode, password: voucherPassword, planName: plan.name,
      retailPrice, wholesalePrice, commission, commissionRate },
    agent: updatedAgent,
    message: `Voucher sold! ${plan.name} for ${retailPrice} USh. Commission: ${commission} USh. Float: ${updatedAgent?.floatBalance} USh.`,
  })
}
