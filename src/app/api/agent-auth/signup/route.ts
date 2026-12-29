import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { hashPassword, createToken } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'

// POST /api/agent-auth/signup
//
// Agent self-registration. Creates a new agent account with:
//   - status: 'pending' (operator must approve + set commission rate + top up float)
//   - floatBalance: 0 (operator tops up after approval)
//   - commissionRate: 0 (operator sets after approval)
//
// The agent can log in immediately but will see a "pending approval" message
// until the operator activates their account. This lets agents sign up
// themselves and lets the operator review + approve at their convenience.

const signupSchema = z.object({
  tenantSlug: z.string(),
  name: z.string().min(2).max(100),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional(),
  password: z.string().min(4).max(100),
})

export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = signupSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const { tenantSlug, name, phone: rawPhone, email, password } = parsed.data

  // Normalize phone
  const phone = normalizePhone(rawPhone)
  if (!phone) {
    return NextResponse.json(
      { error: `Invalid phone number: ${rawPhone}. Use format 0701234567 or +256701234567.` },
      { status: 400 },
    )
  }

  const result = await getTenantDbBySlug(tenantSlug)
  if (!result) {
    return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 })
  }

  // Check if phone already registered
  const existing = await result.db.agent.findUnique({ where: { phone } })
  if (existing) {
    return NextResponse.json(
      { error: `An agent with phone ${phone} already exists. Try logging in instead.` },
      { status: 409 },
    )
  }

  // Hash password
  const passwordHash = await hashPassword(password)

  // Create agent with 'pending' status — operator must approve
  const agent = await result.db.$transaction(async (tx) => {
    const created = await tx.agent.create({
      data: {
        name,
        phone,
        email: email ?? null,
        passwordHash,
        status: 'pending', // requires operator approval
        commissionRate: 0, // operator sets after approval
        floatBalance: 0,
      },
    })

    // Initial ledger entry
    await tx.agentLedger.create({
      data: {
        agentId: created.id,
        type: 'ADJUSTMENT',
        amount: 0,
        reference: 'signup',
        createdBy: agent_name(created.name),
        notes: 'Agent self-registration — pending operator approval',
      },
    })

    return created
  })

  // Auto-login the agent (they can see their pending status)
  const token = createToken({
    agentId: agent.id,
    tenantId: result.tenant.id,
    slug: tenantSlug,
    phone: agent.phone,
    type: 'agent',
  })

  const res = NextResponse.json({
    agent: {
      id: agent.id,
      name: agent.name,
      phone: agent.phone,
      status: agent.status,
      floatBalance: agent.floatBalance,
      commissionRate: agent.commissionRate,
    },
    tenant: { slug: tenantSlug, name: result.tenant.name },
    message: `Welcome, ${name}! Your account is pending operator approval. You'll be able to sell vouchers once the operator activates your account and tops up your float.`,
  })

  res.cookies.set('agent-session', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60,
    path: '/',
  })

  return res
}

// Helper to avoid circular reference in the transaction
function agent_name(name: string): string {
  return name
}
