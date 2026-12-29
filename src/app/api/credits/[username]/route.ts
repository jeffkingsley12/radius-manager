import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

const patchSchema = z.object({
  // Amount to add (positive) or deduct (negative) from creditSeconds
  adjustmentSeconds: z.number().int(),
  reason: z.string().max(500).optional(),
})

// PATCH /api/credits/[username]?tenant=<slug>
// Adjust a voucher's prepaid credit balance. Positive adjustmentSeconds =
// top-up; negative = deduct. Used by:
// - Admins manually topping up a customer's credit
// - The simulated accounting-stop refund (credits back unused time)
// - The simulated auth-time deduction (deducts granted time)
//
// In production, these adjustments happen atomically inside the stored
// procedure called by rlm_sql — this API is the sandbox equivalent.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const { username } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }
  const { adjustmentSeconds } = parsed.data

  const existing = await db.userCredit.findUnique({
    where: { tenantId_username: { tenantId: tenant.id, username } },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Credit record not found' }, { status: 404 })
  }

  // Prevent negative credit (can't use more than you have)
  const newBalance = existing.creditSeconds + adjustmentSeconds
  if (newBalance < 0) {
    return NextResponse.json(
      { error: `Insufficient credit: current balance is ${existing.creditSeconds}s, attempted to deduct ${Math.abs(adjustmentSeconds)}s` },
      { status: 409 },
    )
  }

  // Track totals: positive adjustments increase totalGranted, negative
  // adjustments (deductions) increase totalUsed.
  const data: {
    creditSeconds: number
    totalGrantedSeconds?: { increment: number }
    totalUsedSeconds?: { increment: number }
    lastGrantedAt?: Date
    lastUsedAt?: Date
  } = {
    creditSeconds: newBalance,
  }

  if (adjustmentSeconds > 0) {
    data.totalGrantedSeconds = { increment: adjustmentSeconds }
    data.lastGrantedAt = new Date()
  } else if (adjustmentSeconds < 0) {
    data.totalUsedSeconds = { increment: Math.abs(adjustmentSeconds) }
    data.lastUsedAt = new Date()
  }

  const updated = await db.userCredit.update({
    where: { tenantId_username: { tenantId: tenant.id, username } },
    data,
  })

  return NextResponse.json({
    credit: {
      id: updated.id,
      username: updated.username,
      creditSeconds: updated.creditSeconds,
      totalGrantedSeconds: updated.totalGrantedSeconds,
      totalUsedSeconds: updated.totalUsedSeconds,
      lastGrantedAt: updated.lastGrantedAt,
      lastUsedAt: updated.lastUsedAt,
    },
    adjustment: adjustmentSeconds,
    newBalance: updated.creditSeconds,
  })
}
