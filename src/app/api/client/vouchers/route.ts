import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getTenantDb } from '@/lib/tenant-db'
import { verifyToken, extractToken } from '@/lib/auth'

// GET /api/client/vouchers
// Returns the logged-in client's purchased vouchers with their live RADIUS
// status (expiration, group limits). This is what the client portal displays.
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

  const tenantDb = getTenantDb(tenant.id)

  // All completed orders for this phone number = this client's purchase history
  const orders = await tenantDb.order.findMany({
    where: { phone: payload.phone, status: 'completed', voucher: { not: null } },
    orderBy: { completedAt: 'desc' },
    include: { plan: true },
  })

  if (orders.length === 0) {
    return NextResponse.json({ vouchers: [] })
  }

  // Pull the RADIUS state for each voucher username so we can show live
  // expiration + whether it's still valid.
  const usernames = orders.map((o) => o.voucher!.replace(/-/g, ''))
  const radChecks = await db.radCheck.findMany({
    where: { tenantId: tenant.id, username: { in: usernames } },
    select: { username: true, attribute: true, value: true },
  })
  const radGroups = await db.radUserGroup.findMany({
    where: { tenantId: tenant.id, username: { in: usernames } },
    select: { username: true, groupname: true },
  })

  const checkMap = new Map<
    string,
    { password?: string; expiration?: string }
  >()
  for (const r of radChecks) {
    const e = checkMap.get(r.username) ?? {}
    if (r.attribute === 'Cleartext-Password') e.password = r.value
    if (r.attribute === 'Expiration') e.expiration = r.value
    checkMap.set(r.username, e)
  }
  const groupMap = new Map<string, string>()
  for (const g of radGroups) groupMap.set(g.username, g.groupname)

  // Fetch group limits for display
  const groupnames = Array.from(new Set(radGroups.map((g) => g.groupname)))
  const groupReplies = await db.radGroupReply.findMany({
    where: { tenantId: tenant.id, groupname: { in: groupnames } },
    select: { groupname: true, attribute: true, value: true },
  })
  // Also fetch group check attributes (Simultaneous-Use, etc.)
  const groupChecks = await db.radGroupCheck.findMany({
    where: { tenantId: tenant.id, groupname: { in: groupnames } },
    select: { groupname: true, attribute: true, value: true },
  })
  const groupLimits = new Map<
    string,
    { sessionTimeout?: number; dataLimit?: bigint; simultaneousUse?: number }
  >()
  for (const r of groupReplies) {
    const e = groupLimits.get(r.groupname) ?? {}
    if (r.attribute === 'Session-Timeout') e.sessionTimeout = parseInt(r.value, 10)
    if (r.attribute === 'Mikrotik-Total-Limit') e.dataLimit = BigInt(r.value)
    groupLimits.set(r.groupname, e)
  }
  for (const c of groupChecks) {
    const e = groupLimits.get(c.groupname) ?? {}
    if (c.attribute === 'Simultaneous-Use') e.simultaneousUse = parseInt(c.value, 10)
    groupLimits.set(c.groupname, e)
  }

  const now = Date.now()
  const vouchers = orders.map((o) => {
    const username = o.voucher!.replace(/-/g, '')
    const checks = checkMap.get(username)
    const groupname = groupMap.get(username)
    const limits = groupname ? groupLimits.get(groupname) : undefined
    const expiration = checks?.expiration ? new Date(checks.expiration) : null
    const isExpired = expiration ? expiration.getTime() < now : false

    return {
      code: o.voucher, // formatted XXXX-XXXX
      password: checks?.password ?? null,
      planName: o.plan.name,
      radiusGroup: o.radiusGroup,
      amountUgx: o.amountUgx ?? o.plan.priceUgx,
      purchasedAt: o.completedAt,
      expiration: expiration?.toISOString() ?? null,
      isExpired,
      sessionTimeoutSeconds: limits?.sessionTimeout ?? null,
      dataLimitBytes: limits?.dataLimit?.toString() ?? null,
      simultaneousUse: limits?.simultaneousUse ?? null,
    }
  })

  return NextResponse.json({ vouchers, tenant: { slug: tenant.slug, name: tenant.name } })
}
