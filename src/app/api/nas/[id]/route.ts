import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

const NAS_TYPES = ['other', 'mikrotik', 'cisco', 'juniper', 'huawei', 'ubiquiti', 'aruba'] as const

const patchSchema = z.object({
  label: z.string().max(100).optional(),
  frSecret: z.string().min(8).optional(),
  frType: z.enum(NAS_TYPES).optional(),
  frRequireMessageAuthenticator: z.boolean().optional(),
  frSrcIpaddr: z.string().max(100).optional(),
  frVirtualServer: z.string().max(100).optional(),
})

// PATCH /api/nas/[id]?tenant=<slug> — edit a NAS device's label and/or
// update its FreeRADIUS shared secret and security config. The IP address
// is not editable (it's the identity of the device; changing it would mean
// a different NAS).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const nasIp = await db.nasIp.findFirst({
    where: { id, tenantId: tenant.id },
  })
  if (!nasIp) {
    return NextResponse.json({ error: 'NAS IP not found' }, { status: 404 })
  }

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  // Update label in the registry
  if (parsed.data.label !== undefined) {
    await db.nasIp.update({
      where: { id },
      data: { label: parsed.data.label || null },
    })
  }

  // Build the FreeRADIUS nas table update data
  const frData: Record<string, unknown> = {}
  if (parsed.data.label !== undefined) frData.shortname = parsed.data.label || tenant.name
  if (parsed.data.frSecret) frData.secret = parsed.data.frSecret
  if (parsed.data.frType !== undefined) frData.type = parsed.data.frType
  if (parsed.data.frRequireMessageAuthenticator !== undefined) {
    frData.requireMessageAuthenticator = parsed.data.frRequireMessageAuthenticator
  }
  if (parsed.data.frSrcIpaddr !== undefined) frData.srcIpaddr = parsed.data.frSrcIpaddr || null
  if (parsed.data.frVirtualServer !== undefined) frData.virtualServer = parsed.data.frVirtualServer || null

  // If there's anything to update in the FR nas table, upsert it
  if (Object.keys(frData).length > 0) {
    await db.nas.upsert({
      where: { nasname: nasIp.ip },
      create: {
        nasname: nasIp.ip,
        shortname: parsed.data.label ?? nasIp.label ?? tenant.name,
        type: (frData.type as string) ?? 'other',
        secret: (frData.secret as string) ?? 'changeme-secret',
        requireMessageAuthenticator: frData.requireMessageAuthenticator ?? true,
        srcIpaddr: frData.srcIpaddr ?? null,
        virtualServer: frData.virtualServer ?? null,
      },
      update: frData,
    })
  }

  return NextResponse.json({ ok: true })
}

// DELETE /api/nas/[id]?tenant=<slug>
// Removes a NAS IP from the tenant's registry. Also removes the corresponding
// FreeRADIUS `nas` table entry if one exists (so radiusd stops accepting
// requests from that device after the next reload).
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const nasIp = await db.nasIp.findFirst({
    where: { id, tenantId: tenant.id },
  })
  if (!nasIp) {
    return NextResponse.json({ error: 'NAS IP not found' }, { status: 404 })
  }

  // Delete from the registry
  await db.nasIp.delete({ where: { id } })

  // Also delete from the FreeRADIUS nas table if present
  await db.nas.deleteMany({ where: { nasname: nasIp.ip } })

  return NextResponse.json({ ok: true })
}

