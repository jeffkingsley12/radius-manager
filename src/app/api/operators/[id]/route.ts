import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'

const patchSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().min(1).max(100).optional(),
  role: z.enum(['admin', 'staff']).optional(),
  // Optional password reset. If provided, re-hashes and updates.
  password: z.string().min(6).optional(),
})

// PATCH /api/operators/[id] — update an operator's profile or reset password.
// Email uniqueness is enforced at the DB level (tenantId_email unique); a
// collision returns 409.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const existing = await db.tenantUser.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Operator not found' }, { status: 404 })
  }

  const data: {
    email?: string
    name?: string | null
    role?: string
    passwordHash?: string
  } = {}

  if (parsed.data.email !== undefined) data.email = parsed.data.email.toLowerCase()
  if (parsed.data.name !== undefined) data.name = parsed.data.name
  if (parsed.data.role !== undefined) data.role = parsed.data.role
  if (parsed.data.password !== undefined) {
    data.passwordHash = await hashPassword(parsed.data.password)
  }

  try {
    const updated = await db.tenantUser.update({
      where: { id },
      data,
      include: { tenant: { select: { id: true, slug: true, name: true } } },
    })
    return NextResponse.json({
      operator: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        createdAt: updated.createdAt,
        tenant: updated.tenant,
      },
    })
  } catch (err: unknown) {
    // P2002 = unique constraint violation (duplicate email within tenant)
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
      return NextResponse.json(
        { error: 'An operator with this email already exists for this tenant' },
        { status: 409 },
      )
    }
    throw err
  }
}

// DELETE /api/operators/[id] — permanently delete an operator account.
// Their issued vouchers and RADIUS rows are untouched (those belong to the
// tenant, not the operator); only the login credential is removed.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  const existing = await db.tenantUser.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Operator not found' }, { status: 404 })
  }

  await db.tenantUser.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
