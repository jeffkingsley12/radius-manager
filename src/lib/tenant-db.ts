import { execSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { PrismaClient } from './generated/tenant-client'

// Per-tenant billing DB factory.
//
// Each tenant gets its own SQLite file at db/tenants/<tenantId>.db containing
// ONLY billing tables (Plan, Order, Payment). RADIUS tables stay on the shared
// backend — see lib/db.ts. This is the "SQLite per tenant" half of the
// architecture: low write volume, owned exclusively by the Node app, trivial
// per-tenant backup/restore.
//
// Clients are LRU-cached with a max of MAX_CACHED tenants to bound memory.
// Evicted clients are disconnected. In production with 100+ tenants this means
// only the hot set stays connected; cold tenants re-open on next request
// (SQLite file-open is cheap, ~1ms).

const MAX_CACHED = 50

const globalForTenants = globalThis as unknown as {
  __tenantClients?: Map<string, PrismaClient>
  __tenantOrder?: string[]
}

// Clear any stale cached clients from a previous dev server hot-reload.
// The global cache persists across hot reloads, but old PrismaClient instances
// may not know about new schema models (e.g., after adding Agent/AgentLedger).
// Clearing on module load ensures fresh clients are created after schema changes.
if (globalForTenants.__tenantClients) {
  for (const client of globalForTenants.__tenantClients.values()) {
    void client.$disconnect()
  }
}
const clients: Map<string, PrismaClient> = new Map()
const order: string[] = []

globalForTenants.__tenantClients = clients
globalForTenants.__tenantOrder = order

function tenantDbPath(tenantId: string): string {
  return path.join(process.cwd(), 'db', 'tenants', `${tenantId}.db`)
}

function tenantDbUrl(tenantId: string): string {
  // Use a RELATIVE path for the SQLite URL. Prisma's SQLite driver handles
  // relative paths (resolved from cwd) but absolute paths with the file:
  // scheme can cause "table does not exist" errors on some Prisma versions.
  return `file:db/tenants/${tenantId}.db`
}

// Create the tenant's SQLite file and apply the billing schema to it.
// Called once when a tenant is created. Idempotent — safe to call again.
export function initTenantDb(tenantId: string): void {
  const dir = path.join(process.cwd(), 'db', 'tenants')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  const dbFile = tenantDbPath(tenantId)
  if (existsSync(dbFile)) return // already initialized

  // Run prisma db push against the new file. This creates all tables from
  // tenant-schema.prisma. --skip-generate because the client is already
  // generated at build time.
  execSync(
    'bunx prisma db push --schema=prisma/tenant-schema.prisma --skip-generate --accept-data-loss',
    {
      env: { ...process.env, TENANT_DATABASE_URL: tenantDbUrl(tenantId) },
      stdio: 'pipe',
      cwd: process.cwd(),
    },
  )
}

// Get the cached PrismaClient for a tenant, or open a new one.
// Throws if the tenant's DB file doesn't exist (initTenantDb not called).
export function getTenantDb(tenantId: string): PrismaClient {
  const cached = clients.get(tenantId)
  if (cached) {
    // Move to end of LRU order
    const idx = order.indexOf(tenantId)
    if (idx !== -1) order.splice(idx, 1)
    order.push(tenantId)
    return cached
  }

  if (!existsSync(tenantDbPath(tenantId))) {
    throw new Error(
      `Tenant DB not initialized for ${tenantId}. Call initTenantDb first.`,
    )
  }

  const client = new PrismaClient({
    datasourceUrl: tenantDbUrl(tenantId),
    log: ['error', 'warn'],
  })

  // Evict oldest if at capacity
  while (order.length >= MAX_CACHED) {
    const oldest = order.shift()
    if (!oldest) break
    const oldClient = clients.get(oldest)
    if (oldClient) {
      void oldClient.$disconnect()
      clients.delete(oldest)
    }
  }

  clients.set(tenantId, client)
  order.push(tenantId)
  return client
}

// Look up a tenant by slug and return its billing client.
// Callers should pass the resolved Tenant row's id.
export async function getTenantDbBySlug(
  slug: string,
): Promise<{ tenant: { id: string; slug: string; name: string }; db: PrismaClient } | null> {
  const { db: shared } = await import('./db')
  const tenant = await shared.tenant.findUnique({ where: { slug } })
  if (!tenant) return null
  return { tenant, db: getTenantDb(tenant.id) }
}

// For graceful shutdown / tests.
export async function disconnectAllTenants(): Promise<void> {
  const disconnects = Array.from(clients.values()).map((c) => c.$disconnect())
  await Promise.all(disconnects)
  clients.clear()
  order.length = 0
}
