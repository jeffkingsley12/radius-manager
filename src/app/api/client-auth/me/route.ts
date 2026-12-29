import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyToken, extractToken } from '@/lib/auth'

// GET /api/client-auth/me
export async function GET(req: NextRequest) {
  const token = extractToken(req)
  if (!token) {
    return NextResponse.json({ error: 'No session' }, { status: 401 })
  }
  const payload = verifyToken(token)
  if (!payload || payload.type !== 'client') {
    return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 })
  }

  const tenant = await db.tenant.findUnique({
    where: { id: payload.tenantId },
    select: { id: true, slug: true, name: true, status: true },
  })
  if (!tenant || tenant.status !== 'active') {
    return NextResponse.json({ error: 'Tenant no longer active' }, { status: 403 })
  }

  return NextResponse.json({
    phone: payload.phone,
    tenant: { slug: tenant.slug, name: tenant.name },
  })
}
