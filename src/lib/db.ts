import { PrismaClient } from '@prisma/client'

// Main shared-DB client: master registry (Tenant, NasIp) + RADIUS tables
// (RadCheck, RadUserGroup, RadGroupReply, RadGroupCheck, RadAcct, Nas).
// In production these would be split: registry on its own DB, RADIUS on
// MySQL/Postgres that FreeRADIUS reads directly. Here both live in one SQLite
// file for the sandbox.

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error', 'warn'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
