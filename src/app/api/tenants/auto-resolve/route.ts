import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/tenants/auto-resolve
//
// Multi-strategy tenant auto-resolution. Tries to identify the tenant
// automatically without user input, in priority order:
//
//   1. ?nas_ip=<ip> — NAS IP from captive portal redirect (strongest)
//   2. Client IP subnet → tenant mapping (client's /24 matches NAS /24)
//   3. Cookie: hotspot-billing:tenant — returning user (remembered tenant)
//   4. Fallback: null (caller should show search)
//
// In production, the captive portal (login.html on the router) redirects to:
//   /?nas_ip=$(nas-ip)&client_ip=$(ip)
// This endpoint resolves that to a tenant slug → redirect to /t/<slug>.
//
// Returns: { tenant: { slug, name, status } | null, method: 'nas'|'subnet'|'cookie'|null }

export async function GET(req: NextRequest) {
  const nasIp = req.nextUrl.searchParams.get('nas_ip')
  const clientIp = req.nextUrl.searchParams.get('client_ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip')

  // Strategy 1: NAS IP → tenant (strongest signal)
  if (nasIp) {
    const nasIpRecord = await db.nasIp.findFirst({
      where: { ip: nasIp },
      include: { tenant: { select: { id: true, slug: true, name: true, status: true } } },
    })
    if (nasIpRecord?.tenant?.status === 'active') {
      return NextResponse.json({
        tenant: nasIpRecord.tenant,
        method: 'nas',
      })
    }
  }

  // Strategy 2: Client IP subnet → tenant
  // If the client's /24 subnet matches a NAS IP's /24, route to that tenant.
  // This handles cases where the client's gateway (router) is the NAS.
  if (clientIp && /^\d+\.\d+\.\d+\.\d+$/.test(clientIp)) {
    const subnet = clientIp.split('.').slice(0, 3).join('.')
    const nasMatch = await db.nasIp.findFirst({
      where: { ip: { startsWith: subnet + '.' } },
      include: { tenant: { select: { id: true, slug: true, name: true, status: true } } },
    })
    if (nasMatch?.tenant?.status === 'active') {
      return NextResponse.json({
        tenant: nasMatch.tenant,
        method: 'subnet',
      })
    }
  }

  // Strategy 3: Cookie (returning user — "remember my network")
  const cookieHeader = req.headers.get('cookie') ?? ''
  for (const c of cookieHeader.split(';')) {
    const [k, ...v] = c.trim().split('=')
    if (k === 'hotspot-billing:tenant' && v.length > 0) {
      const slug = v.join('=')
      const tenant = await db.tenant.findUnique({
        where: { slug },
        select: { id: true, slug: true, name: true, status: true },
      })
      if (tenant?.status === 'active') {
        return NextResponse.json({
          tenant,
          method: 'cookie',
        })
      }
    }
  }

  // No auto-resolution possible — caller shows search fallback
  return NextResponse.json({
    tenant: null,
    method: null,
  })
}
