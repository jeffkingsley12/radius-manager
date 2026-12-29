// Auth Index Sync — keeps StaffIndex and ClientIndex in sync with tenant data.
//
// Every time a staff account (operator/agent) is created, updated, or deleted,
// or a voucher is minted, the corresponding index entry in the shared registry
// must be updated. This module provides the sync functions that API routes
// call after modifying tenant data.
//
// The index stores NO passwords — only routing info (identifier → tenantId).
// Password verification always happens in the tenant DB after the index
// resolves which tenant to check.

import { db } from './db'
import { normalizePhone } from './phone'

// ─── Staff Index (operators + agents) ────────────────────────────────────────

export async function syncStaffCreate(params: {
  identifier: string // email (lowercase) or phone (normalized)
  tenantId: string
  tenantSlug: string
  role: 'operator' | 'agent'
  status?: string
}): Promise<void> {
  await db.staffIndex.upsert({
    where: {
      identifier_role: {
        identifier: params.identifier,
        role: params.role,
      },
    },
    create: {
      identifier: params.identifier,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
      role: params.role,
      status: params.status ?? 'active',
    },
    update: {
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
      status: params.status ?? 'active',
    },
  })
}

export async function syncStaffUpdate(params: {
  oldIdentifier?: string // if the identifier changed (email/phone update)
  newIdentifier?: string
  tenantId: string
  tenantSlug: string
  role: 'operator' | 'agent'
  status?: string
}): Promise<void> {
  if (params.oldIdentifier && params.newIdentifier && params.oldIdentifier !== params.newIdentifier) {
    // Identifier changed — delete old entry, create new
    await db.staffIndex.deleteMany({
      where: { identifier: params.oldIdentifier, role: params.role },
    })
    await syncStaffCreate({
      identifier: params.newIdentifier,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
      role: params.role,
      status: params.status,
    })
  } else if (params.newIdentifier) {
    // Just update status/tenant
    await db.staffIndex.upsert({
      where: {
        identifier_role: {
          identifier: params.newIdentifier,
          role: params.role,
        },
      },
      create: {
        identifier: params.newIdentifier,
        tenantId: params.tenantId,
        tenantSlug: params.tenantSlug,
        role: params.role,
        status: params.status ?? 'active',
      },
      update: {
        tenantId: params.tenantId,
        tenantSlug: params.tenantSlug,
        status: params.status ?? 'active',
      },
    })
  }
}

export async function syncStaffDelete(params: {
  identifier: string
  role: 'operator' | 'agent'
}): Promise<void> {
  await db.staffIndex.deleteMany({
    where: { identifier: params.identifier, role: params.role },
  })
}

// ─── Client Index (voucher → tenant mapping) ─────────────────────────────────

export async function syncClientVoucherMinted(params: {
  phone: string // raw phone — will be normalized
  voucher: string
  tenantId: string
  tenantSlug: string
}): Promise<void> {
  const phone = normalizePhone(params.phone) || params.phone
  await db.clientIndex.upsert({
    where: {
      phone_voucher: {
        phone,
        voucher: params.voucher,
      },
    },
    create: {
      phone,
      voucher: params.voucher,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
    },
    update: {
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
    },
  })
}

export async function syncClientVoucherDeleted(params: {
  phone?: string
  voucher: string
}): Promise<void> {
  if (params.phone) {
    const phone = normalizePhone(params.phone) || params.phone
    await db.clientIndex.deleteMany({
      where: { phone, voucher: params.voucher },
    })
  } else {
    await db.clientIndex.deleteMany({
      where: { voucher: params.voucher },
    })
  }
}

// ─── Backfill — populate the index from existing data ────────────────────────

export async function backfillStaffIndex(): Promise<{ operators: number; agents: number }> {
  let operatorCount = 0
  let agentCount = 0

  const tenants = await db.tenant.findMany({
    select: { id: true, slug: true },
  })

  for (const tenant of tenants) {
    // Sync operators (TenantUser is in the shared DB, not the tenant DB)
    const operators = await db.tenantUser.findMany({
      where: { tenantId: tenant.id },
      select: { email: true, role: true },
    })
    for (const op of operators) {
      await syncStaffCreate({
        identifier: op.email.toLowerCase(),
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        role: 'operator',
        status: 'active',
      })
      operatorCount++
    }

    // Sync agents (Agent is in the tenant DB)
    const { getTenantDb } = await import('./tenant-db')
    const tenantDb = getTenantDb(tenant.id)

    try {
      const agents = await tenantDb.agent.findMany({
        select: { phone: true, status: true },
      })
      for (const agent of agents) {
        const phone = normalizePhone(agent.phone) || agent.phone
        await syncStaffCreate({
          identifier: phone,
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          role: 'agent',
          status: agent.status,
        })
        agentCount++
      }
    } catch {
      // Agent table might not exist in some tenant DBs
    }
  }

  return { operators: operatorCount, agents: agentCount }
}

export async function backfillClientIndex(): Promise<number> {
  let count = 0

  const tenants = await db.tenant.findMany({
    select: { id: true, slug: true },
  })

  const { db: sharedDb } = await import('./db')

  for (const tenant of tenants) {
    // Get all radcheck entries (vouchers) for this tenant
    const vouchers = await sharedDb.radCheck.findMany({
      where: {
        tenantId: tenant.id,
        attribute: 'Cleartext-Password',
      },
      select: { username: true },
    })

    // Get phone numbers from orders
    const { getTenantDb } = await import('./tenant-db')
    const tenantDb = getTenantDb(tenant.id)
    const orders = await tenantDb.order.findMany({
      where: { status: 'completed', voucher: { not: null } },
      select: { phone: true, voucher: true },
    })

    for (const order of orders) {
      if (order.voucher) {
        await syncClientVoucherMinted({
          phone: order.phone,
          voucher: order.voucher.replace(/-/g, ''),
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
        })
        count++
      }
    }
  }

  return count
}
