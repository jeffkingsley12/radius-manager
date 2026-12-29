import { NextRequest, NextResponse } from 'next/server'
import { getTenantDbBySlug } from '@/lib/tenant-db'
import { verifyToken, extractToken } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const token = extractToken(req, 'agent-session')
  if (!token) return NextResponse.json({ error: 'No session' }, { status: 401 })
  const payload = verifyToken(token)
  if (!payload || payload.type !== 'agent') {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 })
  }

  const result = await getTenantDbBySlug(payload.slug!)
  if (!result) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })

  const sales = await result.db.agentSale.findMany({
    where: { agentId: payload.agentId! },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return NextResponse.json({
    sales: sales.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
  })
}
