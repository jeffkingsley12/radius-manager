import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyToken, extractToken } from '@/lib/auth'

// GET /api/tenant-auth/me
// Validates the bearer token and returns the tenant operator's session info.
// The frontend calls this on portal load to check if the session is still
// valid (not expired, tenant still active).
export async function GET(req: NextRequest) {
  const token = extractToken(req)
  if (!token) {
    return NextResponse.json({ error: 'No session' }, { status: 401 })
  }
  const payload = verifyToken(token)
  if (!payload || payload.type !== 'tenant') {
    return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 })
  }

  // Re-check the tenant is still active (could have been suspended since login)
  const tenant = await db.tenant.findUnique({
    where: { id: payload.tenantId },
    select: { id: true, slug: true, name: true, status: true },
  })
  if (!tenant || tenant.status !== 'active') {
    return NextResponse.json({ error: 'Tenant no longer active' }, { status: 403 })
  }

  return NextResponse.json({
    user: { email: payload.email, name: payload.name, role: payload.role },
    tenant: { slug: tenant.slug, name: tenant.name },
  })
}
