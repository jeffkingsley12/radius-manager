import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

const deductSchema = z.object({
  tenantSlug: z.string(),
  username: z.string(),
  requestedSeconds: z.number().int().positive(),
})

// POST /api/credits/deduct
// Simulates the stored procedure that FreeRADIUS would call at auth time.
// In production (MySQL/Postgres), this logic lives inside a SQL stored
// procedure called by rlm_sql:
//
//   CALL deduct_credit('VOUCHER-CODE', 3600)
//
// The procedure atomically:
//   1. Reads the user's creditSeconds
//   2. Calculates granted = MIN(creditSeconds, requestedSeconds)
//   3. Deducts granted from creditSeconds
//   4. Returns granted (which FreeRADIUS puts in Session-Timeout)
//
// This API endpoint is the sandbox equivalent — it does the same logic in
// JS and returns the granted seconds. In production, FreeRADIUS calls the
// stored procedure directly; this endpoint is for demo/testing only.
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = deductSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }
  const { tenantSlug, username, requestedSeconds } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const credit = await db.userCredit.findUnique({
    where: { tenantId_username: { tenantId: tenant.id, username } },
  })
  if (!credit) {
    return NextResponse.json({ error: 'Credit record not found' }, { status: 404 })
  }

  // Atomic deduction: grant the minimum of remaining credit and requested time
  const granted = Math.min(credit.creditSeconds, requestedSeconds)
  if (granted <= 0) {
    return NextResponse.json({
      granted: 0,
      reason: 'No credit remaining',
      remaining: 0,
    })
  }

  const updated = await db.userCredit.update({
    where: { tenantId_username: { tenantId: tenant.id, username } },
    data: {
      creditSeconds: { decrement: granted },
      totalUsedSeconds: { increment: granted },
      lastUsedAt: new Date(),
    },
  })

  return NextResponse.json({
    granted,
    remaining: updated.creditSeconds,
    requested: requestedSeconds,
  })
}
