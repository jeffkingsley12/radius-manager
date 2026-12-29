import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

// GET /api/radius-attributes?tenant=<slug>
// Returns the RADIUS group reply/check attributes for a tenant — these are
// the Session-Timeout, Mikrotik-Total-Limit, Expiration, etc. that FreeRADIUS
// sends back in Access-Accept packets. This is the "FreeRADIUS policy" view:
// what limits apply to each plan's group.
//
// Also returns a summary of radcheck/radusergroup/radacct counts so the admin
// can see the RADIUS state at a glance.
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  if (!slug) {
    return NextResponse.json({ error: 'Missing ?tenant=' }, { status: 400 })
  }

  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  const [groupReplies, groupChecks, radCheckCount, radUserGroupCount, radAcctCount] =
    await Promise.all([
      db.radGroupReply.findMany({
        where: { tenantId: tenant.id },
        orderBy: [{ groupname: 'asc' }, { attribute: 'asc' }],
      }),
      db.radGroupCheck.findMany({
        where: { tenantId: tenant.id },
        orderBy: [{ groupname: 'asc' }, { attribute: 'asc' }],
      }),
      db.radCheck.count({ where: { tenantId: tenant.id } }),
      db.radUserGroup.count({ where: { tenantId: tenant.id } }),
      db.radAcct.count({ where: { tenantId: tenant.id } }),
    ])

  // Group by groupname for display. Include `id` so the frontend can target
  // individual attributes for edit/delete.
  const groups = new Map<
    string,
    {
      replies: { id: number; attribute: string; op: string; value: string }[]
      checks: { id: number; attribute: string; op: string; value: string }[]
    }
  >()
  for (const r of groupReplies) {
    const g = groups.get(r.groupname) ?? { replies: [], checks: [] }
    g.replies.push({ id: r.id, attribute: r.attribute, op: r.op, value: r.value })
    groups.set(r.groupname, g)
  }
  for (const c of groupChecks) {
    const g = groups.get(c.groupname) ?? { replies: [], checks: [] }
    g.checks.push({ id: c.id, attribute: c.attribute, op: c.op, value: c.value })
    groups.set(c.groupname, g)
  }

  return NextResponse.json({
    tenant: { slug: tenant.slug, name: tenant.name },
    groups: Array.from(groups.entries()).map(([groupname, attrs]) => ({
      groupname,
      replies: attrs.replies,
      checks: attrs.checks,
    })),
    stats: {
      radCheckEntries: radCheckCount,
      radUserGroupEntries: radUserGroupCount,
      radAcctEntries: radAcctCount,
    },
  })
}

const createSchema = z.object({
  tenantSlug: z.string(),
  groupname: z.string().min(1).max(64),
  type: z.enum(['reply', 'check']).default('reply'),
  attribute: z.string().min(1).max(64),
  op: z.string().default('='),
  value: z.string().min(1).max(256),
})

// POST /api/radius-attributes — add a new RADIUS group reply or check
// attribute. This lets admins add custom attributes like Mikrotik-Rate-Limit
// (bandwidth shaping), Mikrotik-Advertise-Url, or any vendor-specific
// attribute that FreeRADIUS should send in Access-Accept packets for a
// plan's group.
//
// The unique constraint [tenantId, groupname, attribute] prevents duplicates
// — if the attribute already exists for this group, a 409 is returned.
export async function POST(req: NextRequest) {
  const body = await req.json()
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const { tenantSlug, groupname, type, attribute, op, value } = parsed.data

  const tenant = await db.tenant.findUnique({ where: { slug: tenantSlug } })
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }

  try {
    if (type === 'reply') {
      const created = await db.radGroupReply.create({
        data: { tenantId: tenant.id, groupname, attribute, op, value },
      })
      return NextResponse.json({ attribute: created }, { status: 201 })
    } else {
      const created = await db.radGroupCheck.create({
        data: { tenantId: tenant.id, groupname, attribute, op, value },
      })
      return NextResponse.json({ attribute: created }, { status: 201 })
    }
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
      return NextResponse.json(
        { error: `Attribute "${attribute}" already exists for group "${groupname}"` },
        { status: 409 },
      )
    }
    throw err
  }
}
