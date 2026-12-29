// Tenant Context — hard DB isolation boundary.
//
// This module enforces that ALL tenant-scoped database access goes through
// a validated tenant context. It prevents internal bugs from ever crossing
// tenant boundaries by:
//
//   1. Validating the tenant exists + is active before any DB access
//   2. Returning a scoped PrismaClient that is pre-bound to the tenant
//   3. Providing helper functions that always include tenantId in queries
//
// Usage in API routes:
//
//   import { requireTenant } from '@/lib/tenant-context'
//
//   export async function GET(req: NextRequest) {
//     const ctx = await requireTenant(req)
//     if (!ctx) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
//     const { tenant, db } = ctx
//     // All queries on `db` are automatically scoped to this tenant
//     const plans = await db.plan.findMany()  // ← only this tenant's plans
//   }
//
// The tenant is resolved from the ?tenant=<slug> query parameter (existing
// pattern) or from the /t/[slug] route parameter (new pattern).

import { db as sharedDb } from '../db'
import { getTenantDb } from '../tenant-db'
import type { PrismaClient } from '../generated/tenant-client'

export interface TenantContext {
  tenant: {
    id: string
    slug: string
    name: string
    status: string
  }
  db: PrismaClient // tenant-scoped PrismaClient
}

// Resolve a tenant from a slug. Returns null if not found or not active.
// This is the single entry point for all tenant-scoped operations.
export async function resolveTenant(slug: string): Promise<TenantContext | null> {
  const tenant = await sharedDb.tenant.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, status: true },
  })

  if (!tenant) return null
  if (tenant.status !== 'active') return null

  const tenantDb = getTenantDb(tenant.id)
  return { tenant, db: tenantDb }
}

// Require a valid tenant from a request. Extracts the slug from:
//   1. ?tenant=<slug> query param (existing API pattern)
//   2. x-tenant-slug header (for internal calls)
//
// Returns null if the tenant doesn't exist or isn't active.
// API routes should check for null and return 404.
export async function requireTenant(req: Request): Promise<TenantContext | null> {
  const url = new URL(req.url)
  const slug = url.searchParams.get('tenant') || req.headers.get('x-tenant-slug')
  if (!slug) return null
  return resolveTenant(slug)
}

// Verify that a tenantId matches the expected tenant slug.
// This prevents session hijacking where an agent's token contains a tenantId
// but the request is made to a different tenant's API endpoint.
export async function verifyTenantMatch(
  tenantId: string,
  expectedSlug: string,
): Promise<boolean> {
  const tenant = await sharedDb.tenant.findUnique({
    where: { slug: expectedSlug },
    select: { id: true },
  })
  return tenant?.id === tenantId
}

// ─── withTenant: request-scoped execution container ─────────────────────────
//
// This is the recommended pattern for all tenant-scoped API routes. It
// eliminates accidental context leakage by wrapping the handler in a
// closure where `db` and `tenant` are the only variables in scope.
//
// Usage:
//
//   export const GET = withTenant(async ({ db, tenant }, req) => {
//     const plans = await db.plan.findMany()  // ← scoped automatically
//     return NextResponse.json({ plans })
//   })
//
// If the tenant is not found or not active, withTenant automatically
// returns a 404 response — the handler never runs.
//
// Benefits over manual requireTenant():
//   1. No boilerplate (no if (!ctx) return 404)
//   2. Context can't leak — it's a function parameter, not a variable
//   3. Consistent error responses across all routes
//   4. Future-proof: can add logging, metrics, tracing inside the wrapper

import { NextRequest, NextResponse } from 'next/server'

type TenantHandler = (
  ctx: TenantContext,
  req: NextRequest,
) => Promise<NextResponse | Response>

export function withTenant(handler: TenantHandler) {
  return async (req: NextRequest): Promise<NextResponse | Response> => {
    const ctx = await requireTenant(req)
    if (!ctx) {
      return NextResponse.json(
        { error: 'Tenant not found or inactive' },
        { status: 404 },
      )
    }
    try {
      return await handler(ctx, req)
    } catch (err) {
      console.error('[withTenant] Handler error:', err)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }
  }
}

// Variant: withTenantFromSlug — for routes that get the slug from the
// URL path (e.g., /t/[slug]) rather than a query param.
export function withTenantFromSlug(handler: TenantHandler) {
  return async (req: NextRequest, { params }: { params: Promise<{ slug: string }> }): Promise<NextResponse | Response> => {
    const { slug } = await params
    const ctx = await resolveTenant(slug)
    if (!ctx) {
      return NextResponse.json(
        { error: 'Tenant not found or inactive' },
        { status: 404 },
      )
    }
    try {
      return await handler(ctx, req)
    } catch (err) {
      console.error('[withTenantFromSlug] Handler error:', err)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }
  }
}
