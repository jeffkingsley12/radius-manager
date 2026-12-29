import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDb } from '@/lib/tenant-db'
import { verifyPassword, createToken } from '@/lib/auth'

const loginSchema = z.object({
  tenantSlug: z.string(),
  email: z.string().email(),
  password: z.string().min(1),
})

// POST /api/tenant-auth/login
// Operator login with email + password.
//
// If tenantSlug is '_auto': uses StaffIndex for O(1) tenant resolution.
//   1. Look up email in StaffIndex → get tenantId + tenantSlug
//   2. Open that ONE tenant DB
//   3. Verify password
//   4. Return token + tenant slug
//
// If tenantSlug is a real slug: direct lookup (used by /t/[slug] pages).
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }
  const { tenantSlug, email, password } = parsed.data
  const emailLower = email.toLowerCase()

  // ─── Auto-resolution via StaffIndex (O(1)) ────────────────────────────
  if (tenantSlug === '_auto') {
    const indexEntry = await db.staffIndex.findUnique({
      where: {
        identifier_role: {
          identifier: emailLower,
          role: 'operator',
        },
      },
    })

    if (!indexEntry) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    // Open the ONE tenant DB identified by the index
    const tenant = await db.tenant.findUnique({
      where: { id: indexEntry.tenantId },
      select: { id: true, slug: true, name: true, status: true },
    })
    if (!tenant || tenant.status !== 'active') {
      return NextResponse.json({ error: 'Tenant account is suspended' }, { status: 403 })
    }

    const user = await db.tenantUser.findUnique({
      where: { tenantId_email: { tenantId: tenant.id, email: emailLower } },
    })
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    const ok = await verifyPassword(password, user.passwordHash)
    if (!ok) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    const token = createToken({
      type: 'tenant',
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      email: user.email,
      name: user.name ?? undefined,
      role: user.role,
    })

    return NextResponse.json({
      token,
      user: { email: user.email, name: user.name, role: user.role },
      tenant: { slug: tenant.slug, name: tenant.name },
      tenantSlug: tenant.slug,
    })
  }

  // ─── Specific tenant lookup ───────────────────────────────────────────
  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  if (tenant.status !== 'active') {
    return NextResponse.json({ error: 'Tenant account is suspended' }, { status: 403 })
  }

  const user = await db.tenantUser.findUnique({
    where: { tenantId_email: { tenantId: tenant.id, email: emailLower } },
  })
  if (!user) return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })

  const ok = await verifyPassword(password, user.passwordHash)
  if (!ok) return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })

  const token = createToken({
    type: 'tenant', tenantId: tenant.id, tenantSlug: tenant.slug,
    email: user.email, name: user.name ?? undefined, role: user.role,
  })

  return NextResponse.json({
    token,
    user: { email: user.email, name: user.name, role: user.role },
    tenant: { slug: tenant.slug, name: tenant.name },
    tenantSlug: tenant.slug,
  })
}
