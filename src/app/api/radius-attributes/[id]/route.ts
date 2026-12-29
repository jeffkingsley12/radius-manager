import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

const patchSchema = z.object({
  tenantSlug: z.string(),
  type: z.enum(['reply', 'check']),
  op: z.string().optional(),
  value: z.string().min(1).max(256).optional(),
})

// PATCH /api/radius-attributes/[id] — edit an existing group reply/check
// attribute's operator and/or value. The attribute name and group are not
// editable (changing them would mean a different attribute); to change those,
// delete and re-create.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const attrId = parseInt(id, 10)
  if (isNaN(attrId)) {
    return NextResponse.json({ error: 'Invalid attribute id' }, { status: 400 })
  }

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenantSlug, type, op, value } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const data: { op?: string; value?: string } = {}
  if (op !== undefined) data.op = op
  if (value !== undefined) data.value = value

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  }

  try {
    if (type === 'reply') {
      const updated = await db.radGroupReply.update({
        where: { id: attrId },
        data,
      })
      // Verify the attribute belongs to this tenant
      if (updated.tenantId !== tenant.id) {
        await db.radGroupReply.update({ where: { id: attrId }, data: { op: undefined, value: undefined } as never })
        return NextResponse.json({ error: 'Attribute not found for this tenant' }, { status: 404 })
      }
      return NextResponse.json({ attribute: updated })
    } else {
      const updated = await db.radGroupCheck.update({
        where: { id: attrId },
        data,
      })
      if (updated.tenantId !== tenant.id) {
        return NextResponse.json({ error: 'Attribute not found for this tenant' }, { status: 404 })
      }
      return NextResponse.json({ attribute: updated })
    }
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2025') {
      return NextResponse.json({ error: 'Attribute not found' }, { status: 404 })
    }
    throw err
  }
}

// DELETE /api/radius-attributes/[id]?tenant=<slug>&type=reply|check
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const attrId = parseInt(id, 10)
  if (isNaN(attrId)) {
    return NextResponse.json({ error: 'Invalid attribute id' }, { status: 400 })
  }

  const slug = req.nextUrl.searchParams.get('tenant')
  const type = req.nextUrl.searchParams.get('type')
  if (!slug || !type || !['reply', 'check'].includes(type)) {
    return NextResponse.json(
      { error: 'Missing ?tenant= and ?type=reply|check' },
      { status: 400 },
    )
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  try {
    if (type === 'reply') {
      const existing = await db.radGroupReply.findUnique({ where: { id: attrId } })
      if (!existing || existing.tenantId !== tenant.id) {
        return NextResponse.json({ error: 'Attribute not found' }, { status: 404 })
      }
      await db.radGroupReply.delete({ where: { id: attrId } })
    } else {
      const existing = await db.radGroupCheck.findUnique({ where: { id: attrId } })
      if (!existing || existing.tenantId !== tenant.id) {
        return NextResponse.json({ error: 'Attribute not found' }, { status: 404 })
      }
      await db.radGroupCheck.delete({ where: { id: attrId } })
    }
    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2025') {
      return NextResponse.json({ error: 'Attribute not found' }, { status: 404 })
    }
    throw err
  }
}
