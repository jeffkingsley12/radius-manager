import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

// Default portal config — used when a tenant has no PortalConfig row yet.
export const DEFAULT_PORTAL_CONFIG = {
  logoDataUrl: null,
  primaryColor: '#059669',
  welcomeHeading: 'WiFi Voucher Portal',
  welcomeMessage:
    'Enter your phone number and voucher code to view your active vouchers.',
  connectInstructions:
    "1. Connect to the WiFi network.\n2. Open any website — you'll be redirected to the login page.\n3. Enter your voucher code as username and the password shown here.\n4. You're online!",
  footerText: 'Powered by Hotspot Billing',
} as const

// GET /api/portal-config?tenant=<slug>
// Returns the portal branding config for a tenant, with defaults filled in.
// Public endpoint — the client portal needs this before login (to show the
// branded login screen).
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const config = await db.portalConfig.findUnique({
    where: { tenantId: tenant.id },
  })

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    config: {
      ...DEFAULT_PORTAL_CONFIG,
      ...(config ?? {}),
    },
  })
}

const patchSchema = z.object({
  tenantSlug: z.string(),
  logoDataUrl: z.string().nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  welcomeHeading: z.string().max(200).optional(),
  welcomeMessage: z.string().max(1000).optional(),
  connectInstructions: z.string().max(2000).optional(),
  footerText: z.string().max(200).optional(),
})

// PATCH /api/portal-config — upsert the portal branding for a tenant.
// Logo is sent as a base64 data URL (client-side FileReader). Max ~1MB
// enforced by the frontend; the DB column is TEXT so it can hold it.
export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenantSlug, ...updates } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  // Filter out undefined values so we don't overwrite with undefined
  const data: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) data[k] = v
  }

  const config = await db.portalConfig.upsert({
    where: { tenantId: tenant.id },
    create: { tenantId: tenant.id, ...data },
    update: data,
  })

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    config: { ...DEFAULT_PORTAL_CONFIG, ...config },
  })
}
