import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { normalizePhone } from '@/lib/phone'

// GET /api/agents?tenant=<slug>
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  const agents = await result.db.agent.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { sales: true } } },
  })

  return NextResponse.json({
    agents: agents.map((a) => ({
      ...a,
      passwordHash: undefined,
      hasPassword: !!a.passwordHash,
      saleCount: a._count.sales,
      _count: undefined,
    })),
  })
}

const createSchema = z.object({
  tenant: z.string(),
  name: z.string().min(1).max(100),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional().nullable(),
  commissionRate: z.number().min(0).max(1).default(0.10),
  notes: z.string().max(500).optional().nullable(),
})

export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const { tenant: slug, name, phone: rawPhone, email, commissionRate, notes } = parsed.data

  const phone = normalizePhone(rawPhone)
  if (!phone) {
    return NextResponse.json(
      { error: `Invalid phone number: ${rawPhone}. Expected Ugandan format (e.g., 0701234567, +256701234567, or 256701234567).` },
      { status: 400 },
    )
  }

  const result = await getTenantDbBySlug(slug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  const existing = await result.db.agent.findUnique({ where: { phone } })
  if (existing) {
    return NextResponse.json(
      { error: `Agent with phone ${phone} already exists` },
      { status: 409 },
    )
  }

  const agent = await result.db.$transaction(async (tx) => {
    const created = await tx.agent.create({
      data: { name, phone, email: email ?? null, commissionRate, notes: notes ?? null },
    })
    await tx.agentLedger.create({
      data: {
        agentId: created.id,
        type: 'ADJUSTMENT',
        amount: 0,
        reference: 'initial',
        createdBy: 'system',
        notes: 'Agent account created',
      },
    })
    return created
  })

  return NextResponse.json({ agent }, { status: 201 })
}
