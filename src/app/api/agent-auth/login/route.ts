import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { verifyPassword, createToken } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = z.object({
    tenantSlug: z.string(),
    phone: z.string().min(8),
    password: z.string().min(1),
  }).safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const { tenantSlug, phone: rawPhone, password } = parsed.data
  const phone = normalizePhone(rawPhone) || rawPhone

  // ─── Auto-resolution via StaffIndex (O(1)) ────────────────────────────
  if (tenantSlug === '_auto') {
    const indexEntry = await db.staffIndex.findUnique({
      where: {
        identifier_role: {
          identifier: phone,
          role: 'agent',
        },
      },
    })

    if (!indexEntry) {
      return NextResponse.json({ error: 'Invalid phone number or password' }, { status: 401 })
    }

    // Open the ONE tenant DB identified by the index
    const result = await getTenantDbBySlug(indexEntry.tenantSlug)
    if (!result) {
      return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
    }

    const agent = await result.db.agent.findUnique({ where: { phone } })
    if (!agent || !agent.passwordHash) {
      return NextResponse.json({ error: 'Invalid phone number or password' }, { status: 401 })
    }

    const valid = await verifyPassword(password, agent.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid phone number or password' }, { status: 401 })
    }

    const token = createToken({
      agentId: agent.id,
      tenantId: result.tenant.id,
      slug: result.tenant.slug,
      phone: agent.phone,
      type: 'agent',
    })

    const res = NextResponse.json({
      agent: {
        id: agent.id, name: agent.name, phone: agent.phone,
        floatBalance: agent.floatBalance, commissionRate: agent.commissionRate,
        totalSales: agent.totalSales, totalCommission: agent.totalCommission,
      },
      tenant: { slug: result.tenant.slug, name: result.tenant.name },
    })
    res.cookies.set('agent-session', token, {
      httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60, path: '/',
    })
    return res
  }

  // ─── Specific tenant lookup ───────────────────────────────────────────
  const result = await getTenantDbBySlug(tenantSlug)
  if (!result) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })

  const agent = await result.db.agent.findUnique({ where: { phone } })
  if (!agent || !agent.passwordHash) {
    return NextResponse.json({ error: 'Invalid phone number or password' }, { status: 401 })
  }

  if (agent.status !== 'active') {
    return NextResponse.json({ error: 'Your agent account is suspended. Contact the operator.' }, { status: 403 })
  }

  const valid = await verifyPassword(password, agent.passwordHash)
  if (!valid) {
    return NextResponse.json({ error: 'Invalid phone number or password' }, { status: 401 })
  }

  const token = createToken({
    agentId: agent.id, tenantId: result.tenant.id, slug: tenantSlug,
    phone: agent.phone, type: 'agent',
  })

  const res = NextResponse.json({
    agent: {
      id: agent.id, name: agent.name, phone: agent.phone,
      floatBalance: agent.floatBalance, commissionRate: agent.commissionRate,
      totalSales: agent.totalSales, totalCommission: agent.totalCommission,
    },
    tenant: { slug: tenantSlug, name: result.tenant.name },
  })
  res.cookies.set('agent-session', token, {
    httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60, path: '/',
  })
  return res
}
