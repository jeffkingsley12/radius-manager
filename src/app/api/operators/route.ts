import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'

// GET /api/operators?tenant=<slug>
// List operators. If ?tenant= is provided, filters to that tenant. Otherwise
// returns all operators across all tenants (for the admin view).
export async function GET(req: NextRequest) {
  const tenantSlug = req.nextUrl.searchParams.get('tenant')
  const where = tenantSlug
    ? { tenant: { slug: tenantSlug } }
    : undefined

  const operators = await db.tenantUser.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: { tenant: { select: { id: true, slug: true, name: true } } },
  })

  return NextResponse.json({
    operators: operators.map((o) => ({
      id: o.id,
      email: o.email,
      name: o.name,
      role: o.role,
      createdAt: o.createdAt,
      tenant: o.tenant,
    })),
  })
}

const createSchema = z.object({
  tenantSlug: z.string(),
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1).max(100).optional(),
  role: z.enum(['admin', 'staff']).default('staff'),
})

// POST /api/operators — create a new operator account for a tenant.
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenantSlug, email, password, name, role } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  // Check for duplicate email within this tenant
  const existing = await db.tenantUser.findUnique({
    where: {
      tenantId_email: { tenantId: tenant.id, email: email.toLowerCase() },
    },
  })
  if (existing) {
    return NextResponse.json(
      { error: 'An operator with this email already exists for this tenant' },
      { status: 409 },
    )
  }

  const passwordHash = await hashPassword(password)
  const user = await db.tenantUser.create({
    data: {
      tenantId: tenant.id,
      email: email.toLowerCase(),
      passwordHash,
      name: name ?? null,
      role,
    },
    include: { tenant: { select: { id: true, slug: true, name: true } } },
  })

  return NextResponse.json(
    {
      operator: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt,
        tenant: user.tenant,
      },
    },
    { status: 201 },
  )
}
