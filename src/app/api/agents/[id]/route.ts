import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { hashPassword } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'

const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  phone: z.string().min(8).max(20).optional(),
  email: z.string().email().nullable().optional(),
  status: z.enum(['active', 'suspended', 'pending', 'archived']).optional(),
  commissionRate: z.number().min(0).max(1).optional(),
  notes: z.string().max(500).nullable().optional(),
  // Float top-up (positive) or deduction (negative) — creates a ledger entry
  floatAdjustment: z.number().int().optional(),
  floatAdjustmentNote: z.string().max(500).optional(),
  // Set/reset the agent's login password
  password: z.string().min(4).max(100).optional(),
})

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  const existing = await result.db.agent.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const { floatAdjustment, floatAdjustmentNote, password, phone: rawPhone, ...updateData } = parsed.data

  // Normalize phone if provided
  if (rawPhone) {
    const phone = normalizePhone(rawPhone)
    if (!phone) {
      return NextResponse.json(
        { error: `Invalid phone number: ${rawPhone}` },
        { status: 400 },
      )
    }
    updateData.phone = phone
  }

  // Handle password set/reset
  if (password !== undefined) {
    updateData.passwordHash = await hashPassword(password)
  }

  // Handle float adjustment via ledger entry (append-only)
  if (floatAdjustment !== undefined && floatAdjustment !== 0) {
    const newBalance = existing.floatBalance + floatAdjustment
    if (newBalance < 0) {
      return NextResponse.json(
        { error: `Insufficient float. Current balance: ${existing.floatBalance} USh, attempted deduction: ${Math.abs(floatAdjustment)} USh` },
        { status: 409 },
      )
    }

    // Create ledger entry + update cached balance in a transaction
    await result.db.$transaction(async (tx) => {
      await tx.agentLedger.create({
        data: {
          agentId: id,
          type: floatAdjustment > 0 ? 'TOPUP' : 'WITHDRAWAL',
          amount: floatAdjustment,
          reference: 'manual',
          createdBy: 'operator',
          notes: floatAdjustmentNote || (floatAdjustment > 0 ? 'Float top-up' : 'Float deduction'),
        },
      })
      await tx.agent.update({
        where: { id },
        data: { floatBalance: newBalance },
      })
    })
  }

  // Check phone uniqueness if changing
  if (updateData.phone && updateData.phone !== existing.phone) {
    const phoneExists = await result.db.agent.findUnique({
      where: { phone: updateData.phone as string },
    })
    if (phoneExists) {
      return NextResponse.json(
        { error: `Agent with phone ${updateData.phone} already exists` },
        { status: 409 },
      )
    }
  }

  // Apply remaining updates (name, email, status, commissionRate, notes, passwordHash, phone)
  if (Object.keys(updateData).length > 0) {
    await result.db.agent.update({
      where: { id },
      data: updateData as Record<string, unknown>,
    })
  }

  const updated = await result.db.agent.findUnique({ where: { id } })
  return NextResponse.json({
    agent: {
      ...updated,
      passwordHash: undefined,
      hasPassword: !!updated?.passwordHash,
    },
  })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  const existing = await result.db.agent.findUnique({
    where: { id },
    include: { _count: { select: { sales: true } } },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  if (existing._count.sales > 0) {
    return NextResponse.json(
      { error: `Cannot delete agent with ${existing._count.sales} sale(s). Suspend or archive the agent instead to preserve sales history.` },
      { status: 409 },
    )
  }

  await result.db.agent.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
