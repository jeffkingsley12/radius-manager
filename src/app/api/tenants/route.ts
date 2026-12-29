import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { initTenantDb } from '@/lib/tenant-db'

// GET /api/tenants — list all tenants (for the switcher)
export async function GET() {
  const tenants = await db.tenant.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      _count: { select: { nasIps: true } },
    },
  })
  return NextResponse.json({ tenants })
}

const createTenantSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'slug must be lowercase, alphanumeric, hyphens'),
  contactEmail: z.string().email().optional(),
  nasIps: z.array(z.object({ ip: z.string(), label: z.string().optional() })).optional(),
})

// POST /api/tenants — create a tenant + initialize its billing SQLite file
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createTenantSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { name, slug, contactEmail, nasIps } = parsed.data

  const existing = await db.tenant.findUnique({ where: { slug } })
  if (existing) {
    return NextResponse.json(
      { error: `Tenant with slug '${slug}' already exists` },
      { status: 409 },
    )
  }

  // Create the tenant row first (id needed for the db file name)
  const tenant = await db.tenant.create({
    data: {
      name,
      slug,
      contactEmail,
      dbFile: `db/tenants/${slug}.db`, // informational; actual path uses id
    },
  })

  // Initialize the per-tenant SQLite file with the billing schema.
  // This runs `prisma db push --schema=prisma/tenant-schema.prisma` against
  // the new file. After this, getTenantDb(tenant.id) works.
  try {
    initTenantDb(tenant.id)
  } catch (err) {
    // Roll back the tenant row if DB init failed
    await db.tenant.delete({ where: { id: tenant.id } })
    throw err
  }

  // Register NAS IPs if provided
  if (nasIps && nasIps.length > 0) {
    await db.nasIp.createMany({
      data: nasIps.map((n) => ({
        tenantId: tenant.id,
        ip: n.ip,
        label: n.label ?? null,
      })),
    })
  }

  return NextResponse.json(
    { tenant: { ...tenant, nasIps: nasIps ?? [] } },
    { status: 201 },
  )
}
