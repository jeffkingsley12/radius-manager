import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { ensurePlanGroup } from '@/lib/radius/provision'

const patchSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  active: z.boolean().optional(),
  priceUgx: z.number().int().positive().optional(),
  sessionTimeoutSeconds: z.number().int().positive().optional(),
  dataLimitBytes: z.string().regex(/^\d+$/).optional(),
  validitySeconds: z.number().int().positive().optional(),
  simultaneousUse: z.number().int().min(0).nullable().optional(),
})

// PATCH /api/plans/[id]?tenant=<slug> — update a plan; if limits change,
// re-provision the RADIUS group so existing vouchers pick up the new limits
// at their next re-auth.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  const { tenant, db: tenantDb } = result

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 })
  }

  const existing = await tenantDb.plan.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Plan not found' }, { status: 404 })

  const data: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) data.name = parsed.data.name
  if (parsed.data.active !== undefined) data.active = parsed.data.active
  if (parsed.data.priceUgx !== undefined) data.priceUgx = parsed.data.priceUgx
  if (parsed.data.sessionTimeoutSeconds !== undefined) data.sessionTimeoutSeconds = parsed.data.sessionTimeoutSeconds
  if (parsed.data.dataLimitBytes !== undefined) data.dataLimitBytes = BigInt(parsed.data.dataLimitBytes)
  if (parsed.data.validitySeconds !== undefined) data.validitySeconds = parsed.data.validitySeconds
  if (parsed.data.simultaneousUse !== undefined) data.simultaneousUse = parsed.data.simultaneousUse

  const updated = await tenantDb.plan.update({ where: { id }, data })

  // If session/data/validity limits or simultaneousUse changed, re-provision
  // the RADIUS group so already-issued vouchers inherit the new limits
  // retroactively at their next re-auth.
  const limitsChanged =
    parsed.data.sessionTimeoutSeconds !== undefined ||
    parsed.data.dataLimitBytes !== undefined ||
    parsed.data.validitySeconds !== undefined ||
    parsed.data.simultaneousUse !== undefined
  if (limitsChanged) {
    await ensurePlanGroup(tenant.id, {
      radiusGroup: updated.radiusGroup,
      sessionTimeoutSeconds: updated.sessionTimeoutSeconds,
      dataLimitBytes: updated.dataLimitBytes,
      validitySeconds: updated.validitySeconds,
      simultaneousUse: updated.simultaneousUse,
    })
  }

  return NextResponse.json({
    plan: { ...updated, dataLimitBytes: updated.dataLimitBytes.toString() },
  })
}

// DELETE /api/plans/[id]?tenant=<slug> — permanently delete a plan from the
// tenant's billing DB. The RADIUS group is NOT deleted — existing vouchers
// already issued on this plan keep working until they expire (the group reply
// attributes persist in radgroupreply). New vouchers can't be issued on a
// deleted plan because the plan row no longer exists.
//
// If the plan has orders, we block deletion to preserve audit history. Use
// the "disable" toggle (PATCH { active: false }) instead to hide it from
// new sales while keeping historical data intact.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })

  const result = await getTenantDbBySlug(slug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })

  const existing = await result.db.plan.findUnique({
    where: { id },
    include: { _count: { select: { orders: true } } },
  })
  if (!existing) return NextResponse.json({ error: 'Plan not found' }, { status: 404 })

  if (existing._count.orders > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete a plan with ${existing._count.orders} order(s). Disable it instead to preserve sales history.`,
      },
      { status: 409 },
    )
  }

  // No orders — safe to delete. Also clean up the RADIUS group since no
  // vouchers reference it.
  await db.radGroupReply.deleteMany({
    where: { tenantId: result.tenant.id, groupname: existing.radiusGroup },
  })
  await db.radGroupCheck.deleteMany({
    where: { tenantId: result.tenant.id, groupname: existing.radiusGroup },
  })
  await result.db.plan.delete({ where: { id } })

  return NextResponse.json({ ok: true })
}

