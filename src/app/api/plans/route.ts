import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { ensurePlanGroup } from '@/lib/radius/provision'

// GET /api/plans?tenant=<slug> — list plans for a tenant
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  const plans = await result.db.plan.findMany({
    orderBy: { priceUgx: 'asc' },
    include: { _count: { select: { orders: true } } },
  })

  return NextResponse.json({
    plans: plans.map((p) => ({
      ...p,
      dataLimitBytes: p.dataLimitBytes.toString(), // BigInt → string for JSON
      orderCount: p._count.orders,
      _count: undefined,
    })),
  })
}

const createPlanSchema = z.object({
  tenant: z.string(),
  name: z.string().min(1).max(50),
  priceUgx: z.number().int().positive(),
  sessionTimeoutSeconds: z.number().int().positive(),
  dataLimitBytes: z.string().regex(/^\d+$/).transform((s) => BigInt(s)),
  validitySeconds: z.number().int().positive(),
  simultaneousUse: z.number().int().min(0).nullable().optional(),
  active: z.boolean().default(true),
})

// POST /api/plans — create a plan + provision its RADIUS group idempotently
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createPlanSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenant: slug, name, priceUgx, sessionTimeoutSeconds, dataLimitBytes, validitySeconds, simultaneousUse, active } = parsed.data

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }
  const { tenant, db: tenantDb } = result

  // Derive a RADIUS group name from tenant slug + plan name.
  // Lowercase, hyphenated, unique within the tenant's namespace.
  const radiusGroup = `${slug}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  // Idempotently provision the RADIUS group (Session-Timeout + Total-Limit
  // reply attributes + Simultaneous-Use check attribute). Safe to re-run.
  await ensurePlanGroup(tenant.id, {
    radiusGroup,
    sessionTimeoutSeconds,
    dataLimitBytes,
    validitySeconds,
    simultaneousUse: simultaneousUse ?? 1,
  })

  // Create the plan in the tenant's billing DB
  const plan = await tenantDb.plan.create({
    data: {
      name,
      priceUgx,
      radiusGroup,
      sessionTimeoutSeconds,
      dataLimitBytes,
      validitySeconds,
      simultaneousUse: simultaneousUse ?? 1,
      active,
    },
  })

  return NextResponse.json(
    {
      plan: {
        ...plan,
        dataLimitBytes: plan.dataLimitBytes.toString(),
      },
    },
    { status: 201 },
  )
}
