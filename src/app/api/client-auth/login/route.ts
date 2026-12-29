import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { createToken } from '@/lib/auth'

const loginSchema = z.object({
  tenantSlug: z.string(),
  phone: z.string().min(8).max(20),
  voucherCode: z.string().min(4).max(20),
})

// POST /api/client-auth/login
// A hotspot customer logs in with their phone number + a voucher code they
// purchased. The voucher code must exist in this tenant's orders under the
// same phone number — that's the proof of identity. No separate client
// account table is needed: a voucher IS the credential.
//
// The voucher code may be entered with or without the "XXXX-XXXX" hyphen
// formatting; we normalize by stripping non-alphanumeric chars before lookup.
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenantSlug, phone, voucherCode } = parsed.data

  const result = await getTenantDbBySlug(tenantSlug)
  if (!result) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }
  const { tenant, db: tenantDb } = result

  if (tenant.status !== 'active') {
    return NextResponse.json(
      { error: 'This hotspot service is currently unavailable' },
      { status: 403 },
    )
  }

  // Normalize the voucher code: strip the display hyphens so "XXXX-XXXX"
  // matches the stored "XXXXXXXX" form in radcheck/orders.
  const normalizedCode = voucherCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase()

  // Find an order matching this phone + voucher code. This is the identity
  // check: the customer proves they own the phone by knowing a voucher code
  // purchased from it.
  const order = await tenantDb.order.findFirst({
    where: {
      phone,
      voucher: normalizedCode,
      status: 'completed',
    },
    include: { plan: true },
  })

  if (!order) {
    return NextResponse.json(
      { error: 'No voucher found for this phone number and code' },
      { status: 401 },
    )
  }

  const token = createToken({
    type: 'client',
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    phone,
  })

  return NextResponse.json({
    token,
    tenant: { slug: tenant.slug, name: tenant.name },
    phone,
  })
}
