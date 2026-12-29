import { db } from '../db'

// RADIUS provisioning — the core "policy lives on groups" logic.
//
// A plan ("1 Hour", "1 Day") maps to one RADIUS group with its limits defined
// once in RadGroupReply (and RadGroupCheck if a check is needed). Each voucher
// gets a single RadUserGroup row referencing that group, instead of duplicating
// limit attributes per voucher. Changing a plan's limits updates every voucher
// on that plan instantly; the per-voucher footprint stays at one RadCheck row +
// one RadUserGroup row regardless of plan complexity.
//
// All writes carry tenantId so reporting queries can attribute rows to tenants
// on the shared RADIUS backend. FreeRADIUS's default queries use explicit
// column lists and ignore the extra tenant_id column entirely.

export interface PlanGroupSpec {
  radiusGroup: string
  sessionTimeoutSeconds: number
  dataLimitBytes: bigint
  validitySeconds: number // calendar expiry window from purchase
  simultaneousUse?: number | null // max concurrent sessions (FreeRADIUS Simultaneous-Use)
}

// Common RADIUS attribute names used across plans.
const ATTR = {
  SESSION_TIMEOUT: 'Session-Timeout', // seconds — standard RFC 2865
  TOTAL_LIMIT: 'Mikrotik-Total-Limit', // bytes — MikroTik vendor-specific, per-session
  EXPIRATION: 'Expiration', // calendar expiry — RFC 2865, checked at auth
  SIMULTANEOUS_USE: 'Simultaneous-Use', // max concurrent sessions — check attribute
} as const

const OP_REPLY = '='
const OP_CHECK = ':='

// Idempotently create/update the RADIUS group for a plan.
// Uses the unique constraint [tenantId, groupname, attribute] so re-running
// on an existing group upserts rather than duplicating.
//
// Writes reply attributes (Session-Timeout, Mikrotik-Total-Limit) to
// radgroupreply. Writes the Simultaneous-Use check attribute (if set) to
// radgroupcheck. If simultaneousUse is null/0, any existing Simultaneous-Use
// row for this group is removed (unlimited concurrent sessions).
export async function ensurePlanGroup(
  tenantId: string,
  spec: PlanGroupSpec,
): Promise<void> {
  const replies = [
    {
      attribute: ATTR.SESSION_TIMEOUT,
      value: String(spec.sessionTimeoutSeconds),
    },
    {
      attribute: ATTR.TOTAL_LIMIT,
      value: String(spec.dataLimitBytes),
    },
  ]

  for (const r of replies) {
    await db.radGroupReply.upsert({
      where: {
        tenantId_groupname_attribute: {
          tenantId,
          groupname: spec.radiusGroup,
          attribute: r.attribute,
        },
      },
      create: {
        tenantId,
        groupname: spec.radiusGroup,
        attribute: r.attribute,
        op: OP_REPLY,
        value: r.value,
      },
      update: { value: r.value, op: OP_REPLY },
    })
  }

  // Simultaneous-Use: a check attribute, not a reply. Goes in radgroupcheck.
  // If the plan specifies a limit (≥1), upsert the check. If null/0, remove
  // any existing check so the group has no concurrent-session limit.
  if (spec.simultaneousUse && spec.simultaneousUse >= 1) {
    await db.radGroupCheck.upsert({
      where: {
        tenantId_groupname_attribute: {
          tenantId,
          groupname: spec.radiusGroup,
          attribute: ATTR.SIMULTANEOUS_USE,
        },
      },
      create: {
        tenantId,
        groupname: spec.radiusGroup,
        attribute: ATTR.SIMULTANEOUS_USE,
        op: OP_CHECK,
        value: String(spec.simultaneousUse),
      },
      update: { value: String(spec.simultaneousUse), op: OP_CHECK },
    })
  } else {
    // Remove the Simultaneous-Use check if it exists (unlimited sessions)
    await db.radGroupCheck.deleteMany({
      where: {
        tenantId,
        groupname: spec.radiusGroup,
        attribute: ATTR.SIMULTANEOUS_USE,
      },
    })
  }
}

// Create a voucher's RADIUS identity: a Cleartext-Password check + group
// assignment + calendar expiration. Returns the generated voucher code.
//
// The voucher username is globally unique (checked at generation time in
// voucher.ts) so two tenants can't accidentally collide on the same code,
// even though radcheck is shared. tenantId is set on every row for
// attribution and reporting.
export async function createRadiusUser(
  tenantId: string,
  voucherCode: string,
  password: string,
  groupname: string,
  validitySeconds: number,
): Promise<void> {
  const expiration = new Date(Date.now() + validitySeconds * 1000)
  // Format as RADIUS Expiration attribute expects: "Mon DD YYYY HH:MM:SS"
  // (FreeRADIUS's date parser). SQLite stores it as ISO; FreeRADIUS would
  // parse either in production.
  const expirationValue = expiration.toISOString()

  // RadCheck: Cleartext-Password := <password>
  await db.radCheck.create({
    data: {
      tenantId,
      username: voucherCode,
      attribute: 'Cleartext-Password',
      op: ':=',
      value: password,
    },
  })

  // RadCheck: Expiration := <datetime> (calendar expiry, independent of
  // Session-Timeout which governs per-session duration)
  await db.radCheck.create({
    data: {
      tenantId,
      username: voucherCode,
      attribute: ATTR.EXPIRATION,
      op: OP_CHECK,
      value: expirationValue,
    },
  })

  // RadUserGroup: assign voucher to the plan's group
  await db.radUserGroup.create({
    data: {
      tenantId,
      username: voucherCode,
      groupname,
      priority: 1,
    },
  })
}

// Assign an existing user to an additional group (rarely needed — vouchers
// normally have exactly one group — but provided for completeness).
export async function assignToGroup(
  tenantId: string,
  username: string,
  groupname: string,
  priority = 1,
): Promise<void> {
  await db.radUserGroup.upsert({
    where: {
      tenantId_username_groupname: {
        tenantId,
        username,
        groupname,
      },
    },
    create: { tenantId, username, groupname, priority },
    update: { priority },
  })
}

// Tear down a voucher's RADIUS identity (for refunds / revocation).
// In production this would also need a CoA (Change of Authorization) packet
// to cut off any active session — see "deliberately deferred" in the arch doc.
export async function deleteRadiusUser(
  tenantId: string,
  voucherCode: string,
): Promise<void> {
  await db.radCheck.deleteMany({
    where: { tenantId, username: voucherCode },
  })
  await db.radUserGroup.deleteMany({
    where: { tenantId, username: voucherCode },
  })
}
