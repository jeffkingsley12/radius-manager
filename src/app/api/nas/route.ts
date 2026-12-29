import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

// Common NAS types for the dropdown. FreeRADIUS's nastype field enables
// vendor-specific attribute handling. "other" is the safe default.
const NAS_TYPES = ['other', 'mikrotik', 'cisco', 'juniper', 'huawei', 'ubiquiti', 'aruba'] as const

// GET /api/nas?tenant=<slug>
// Returns NAS devices for a tenant (from the NasIp registry) plus the
// corresponding FreeRADIUS `nas` table entries (what radiusd reads to accept
// Access-Requests). The two are joined on IP address.
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const nasIps = await db.nasIp.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: 'asc' },
  })

  // Fetch all FreeRADIUS nas entries and build a lookup by nasname (IP)
  const frNas = await db.nas.findMany({ orderBy: { nasname: 'asc' } })
  const frNasMap = new Map(frNas.map((n) => [n.nasname, n]))

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    nasIps: nasIps.map((n) => {
      const fr = frNasMap.get(n.ip)
      return {
        id: n.id,
        ip: n.ip,
        label: n.label,
        createdAt: n.createdAt,
        // FreeRADIUS nas table fields (joined)
        frConfigured: !!fr,
        frType: fr?.type ?? null,
        frRequireMessageAuthenticator: fr?.requireMessageAuthenticator ?? null,
        frSrcIpaddr: fr?.srcIpaddr ?? null,
        frVirtualServer: fr?.virtualServer ?? null,
        hasSecret: !!fr, // don't expose the actual secret
      }
    }),
    // Also return standalone FR entries not in any tenant's registry
    // (for completeness — operators may have manually configured some)
    frNasEntries: frNas.map((n) => ({
      id: n.id,
      nasname: n.nasname,
      shortname: n.shortname,
      type: n.type,
      requireMessageAuthenticator: n.requireMessageAuthenticator,
      srcIpaddr: n.srcIpaddr,
      virtualServer: n.virtualServer,
      hasSecret: true,
    })),
    nasTypes: NAS_TYPES,
  })
}

const createSchema = z.object({
  tenantSlug: z.string(),
  ip: z.string().min(1).max(100),
  label: z.string().max(100).optional(),
  // Optional: also create a FreeRADIUS nas table entry with a shared secret.
  // In production, radiusd needs this to accept requests from the NAS.
  frSecret: z.string().min(8).optional(),
  frType: z.enum(NAS_TYPES).default('other'),
  frRequireMessageAuthenticator: z.boolean().default(true),
  frSrcIpaddr: z.string().max(100).optional(),
  frVirtualServer: z.string().max(100).optional(),
})

// POST /api/nas — register a NAS IP for a tenant. Optionally also creates a
// FreeRADIUS `nas` table entry with a shared secret so radiusd can accept
// Access-Requests from this device. The `nas` table entry includes security
// fields like requireMessageAuthenticator (Blast-RADIUS mitigation).
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const {
    tenantSlug, ip, label, frSecret,
    frType, frRequireMessageAuthenticator, frSrcIpaddr, frVirtualServer,
  } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  // Check for duplicate IP within this tenant
  const existing = await db.nasIp.findFirst({
    where: { tenantId: tenant.id, ip },
  })
  if (existing) {
    return NextResponse.json(
      { error: 'This NAS IP is already registered for this tenant' },
      { status: 409 },
    )
  }

  await db.nasIp.create({
    data: { tenantId: tenant.id, ip, label: label ?? null },
  })

  // Optionally create a FreeRADIUS nas entry with the full security config
  if (frSecret) {
    await db.nas.upsert({
      where: { nasname: ip },
      create: {
        nasname: ip,
        shortname: label ?? tenant.name,
        type: frType,
        secret: frSecret,
        requireMessageAuthenticator: frRequireMessageAuthenticator,
        srcIpaddr: frSrcIpaddr ?? null,
        virtualServer: frVirtualServer ?? null,
      },
      update: {
        secret: frSecret,
        shortname: label ?? tenant.name,
        type: frType,
        requireMessageAuthenticator: frRequireMessageAuthenticator,
        srcIpaddr: frSrcIpaddr ?? null,
        virtualServer: frVirtualServer ?? null,
      },
    })
  }

  return NextResponse.json({ ok: true }, { status: 201 })
}
