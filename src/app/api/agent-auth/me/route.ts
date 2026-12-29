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

  const agent = await result.db.agent.findUnique({
    where: { id: payload.agentId! },
    select: {
      id: true, name: true, phone: true, email: true, status: true,
      commissionRate: true, floatBalance: true, totalSales: true, totalCommission: true,
    },
  })

  if (!agent) return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  // Return the agent even if pending/suspended — the UI will show the appropriate message
  return NextResponse.json({ agent, tenant: { slug: result.tenant.slug, name: result.tenant.name } })
}
