import { db } from '../src/lib/db'
import { initTenantDb, getTenantDb } from '../src/lib/tenant-db'
import { ensurePlanGroup } from '../src/lib/radius/provision'
import { processPaymentCallback } from '../src/lib/payment'
import { hashPassword } from '../src/lib/auth'
import { createHmac, randomUUID } from 'node:crypto'

// Seed script — creates demo tenants, plans, and simulated payments so the
// dashboard has real data on first load.
// Run with: bun run scripts/seed.ts

interface SeedTenant {
  name: string
  slug: string
  contactEmail: string
  nasIps: { ip: string; label: string }[]
  plans: {
    name: string
    priceUgx: number
    sessionTimeoutSeconds: number
    dataLimitBytes: bigint
    validitySeconds: number
    simultaneousUse?: number
  }[]
}

const TENANTS: SeedTenant[] = [
  {
    name: 'Kampala WiFi Co',
    slug: 'kampala-wifi',
    contactEmail: 'ops@kampalawifi.co.ug',
    nasIps: [
      { ip: '10.10.0.1', label: 'Kamwokya Hotspot' },
      { ip: '10.10.1.1', label: 'Ntinda Hotspot' },
    ],
    plans: [
      { name: '1 Hour', priceUgx: 500, sessionTimeoutSeconds: 3600, dataLimitBytes: BigInt(500 * 1024 * 1024), validitySeconds: 24 * 3600 },
      { name: '1 Day', priceUgx: 2000, sessionTimeoutSeconds: 24 * 3600, dataLimitBytes: BigInt(2 * 1024 * 1024 * 1024), validitySeconds: 48 * 3600 },
      { name: '1 Week', priceUgx: 10000, sessionTimeoutSeconds: 24 * 3600, dataLimitBytes: BigInt(10 * 1024 * 1024 * 1024), validitySeconds: 7 * 24 * 3600 },
    ],
  },
  {
    name: 'Entebbe Hotspots',
    slug: 'entebbe-hotspots',
    contactEmail: 'admin@entebbehotspots.ug',
    nasIps: [{ ip: '10.20.0.1', label: 'Airport Road' }],
    plans: [
      { name: 'Quick 30min', priceUgx: 300, sessionTimeoutSeconds: 1800, dataLimitBytes: BigInt(200 * 1024 * 1024), validitySeconds: 6 * 3600 },
      { name: 'Daily', priceUgx: 2500, sessionTimeoutSeconds: 24 * 3600, dataLimitBytes: BigInt(3 * 1024 * 1024 * 1024), validitySeconds: 48 * 3600 },
    ],
  },
  {
    name: 'Gulu Net',
    slug: 'gulu-net',
    contactEmail: 'support@gulunet.ug',
    nasIps: [{ ip: '10.30.0.1', label: 'Main Street' }],
    plans: [
      { name: 'Hourly', priceUgx: 1000, sessionTimeoutSeconds: 3600, dataLimitBytes: BigInt(1 * 1024 * 1024 * 1024), validitySeconds: 24 * 3600 },
      { name: 'Weekly Unlimited', priceUgx: 15000, sessionTimeoutSeconds: 24 * 3600, dataLimitBytes: BigInt(50 * 1024 * 1024 * 1024), validitySeconds: 7 * 24 * 3600 },
    ],
  },
]

async function simulatePayment(
  slug: string,
  provider: 'mtn' | 'airtel',
  phone: string,
  amountUgx: number,
  planName: string,
): Promise<void> {
  const transactionId = `${provider}-${randomUUID()}`
  const tenant = await db.tenant.findUnique({ where: { slug } })
  if (!tenant) throw new Error(`Tenant ${slug} not found`)
  const tenantDb = getTenantDb(tenant.id)
  const plan = await tenantDb.plan.findFirst({ where: { name: planName } })
  if (!plan) throw new Error(`Plan ${planName} not found`)

  await tenantDb.order.create({
    data: {
      transactionId, phone, planId: plan.id, radiusGroup: plan.radiusGroup,
      status: 'pending', provider, amountUgx,
    },
  })

  const sharedSecret = process.env.WEBHOOK_SECRET ?? 'dev-webhook-shared-secret'
  const eventBody =
    provider === 'mtn'
      ? JSON.stringify({
          financialTransactionId: transactionId.replace(/^(mtn|airtel)-/, ''),
          amount: String(amountUgx), currency: 'UGX', status: 'SUCCESSFUL',
          payer: { partyIdType: 'MSISDN', partyId: phone },
        })
      : JSON.stringify({
          transaction_id: transactionId.replace(/^(mtn|airtel)-/, ''),
          amount: String(amountUgx), currency: 'UGX', status: 'SUCCESSFUL',
          customer: { msisdn: phone },
        })

  const signature = createHmac('sha256', sharedSecret).update(eventBody).digest('hex')
  const headers = new Headers({
    'content-type': 'application/json',
    ...(provider === 'mtn' ? { 'x-mtn-signature': signature } : { signature }),
  })

  const { getProvider } = await import('../src/lib/providers')
  await import('../src/lib/providers/all')
  const p = getProvider(provider)
  const event = p.verifyWebhook(headers, eventBody)
  const result = await processPaymentCallback(slug, provider, event)
  console.log(`  ✓ ${slug}: ${planName} via ${provider} → voucher ${result.voucher}`)
}

async function main() {
  console.log('Seeding demo data...')
  for (const seed of TENANTS) {
    const existing = await db.tenant.findUnique({ where: { slug: seed.slug } })
    let tenant = existing
    if (!tenant) {
      tenant = await db.tenant.create({
        data: { name: seed.name, slug: seed.slug, contactEmail: seed.contactEmail, dbFile: `db/tenants/${seed.slug}.db` },
      })
      initTenantDb(tenant.id)
      console.log(`+ Tenant: ${seed.name} (${seed.slug})`)
      await db.nasIp.createMany({
        data: seed.nasIps.map((n) => ({ tenantId: tenant!.id, ip: n.ip, label: n.label })),
      })

      // Create a demo operator account for this tenant.
      // Email = <slug>-admin@hotspot.demo, Password = "portal123"
      const opEmail = `${seed.slug}@hotspot.demo`
      const passwordHash = await hashPassword('portal123')
      await db.tenantUser.create({
        data: {
          tenantId: tenant.id,
          email: opEmail,
          passwordHash,
          name: `${seed.name} Admin`,
          role: 'admin',
        },
      })
      console.log(`  + Operator login: ${opEmail} / portal123`)
      console.log(`    Portal URL: http://localhost:3000/?portal=${seed.slug}`)
    } else {
      console.log(`= Tenant exists: ${seed.name}`)
      // Ensure the operator account exists even on re-seed
      const opEmail = `${seed.slug}@hotspot.demo`
      const existingUser = await db.tenantUser.findUnique({
        where: { tenantId_email: { tenantId: tenant.id, email: opEmail } },
      })
      if (!existingUser) {
        const passwordHash = await hashPassword('portal123')
        await db.tenantUser.create({
          data: {
            tenantId: tenant.id,
            email: opEmail,
            passwordHash,
            name: `${seed.name} Admin`,
            role: 'admin',
          },
        })
        console.log(`  + Operator login: ${opEmail} / portal123`)
      }
    }

    const tenantDb = getTenantDb(tenant.id)
    for (const p of seed.plans) {
      const radiusGroup = `${seed.slug}-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      const existingPlan = await tenantDb.plan.findUnique({ where: { radiusGroup } })
      if (existingPlan) { console.log(`  = Plan exists: ${p.name}`); continue }
      await ensurePlanGroup(tenant.id, {
        radiusGroup, sessionTimeoutSeconds: p.sessionTimeoutSeconds,
        dataLimitBytes: p.dataLimitBytes, validitySeconds: p.validitySeconds,
        simultaneousUse: p.simultaneousUse ?? 1,
      })
      await tenantDb.plan.create({
        data: {
          name: p.name, priceUgx: p.priceUgx, radiusGroup,
          sessionTimeoutSeconds: p.sessionTimeoutSeconds, dataLimitBytes: p.dataLimitBytes,
          validitySeconds: p.validitySeconds, simultaneousUse: p.simultaneousUse ?? 1, active: true,
        },
      })
      console.log(`  + Plan: ${p.name} (${p.priceUgx} UGX)`)
    }
  }

  console.log('\nSimulating payments...')
  const phones = ['256772123456', '256772987654', '256701234567', '256701987654', '256782111222', '256782333444', '256752555666', '256752777888']
  const scenarios = [
    { slug: 'kampala-wifi', provider: 'mtn' as const, plan: '1 Hour', amount: 500 },
    { slug: 'kampala-wifi', provider: 'mtn' as const, plan: '1 Day', amount: 2000 },
    { slug: 'kampala-wifi', provider: 'airtel' as const, plan: '1 Day', amount: 2000 },
    { slug: 'kampala-wifi', provider: 'mtn' as const, plan: '1 Week', amount: 10000 },
    { slug: 'kampala-wifi', provider: 'airtel' as const, plan: '1 Hour', amount: 500 },
    { slug: 'kampala-wifi', provider: 'mtn' as const, plan: '1 Day', amount: 2000 },
    { slug: 'entebbe-hotspots', provider: 'airtel' as const, plan: 'Daily', amount: 2500 },
    { slug: 'entebbe-hotspots', provider: 'mtn' as const, plan: 'Quick 30min', amount: 300 },
    { slug: 'entebbe-hotspots', provider: 'airtel' as const, plan: 'Daily', amount: 2500 },
    { slug: 'gulu-net', provider: 'mtn' as const, plan: 'Hourly', amount: 1000 },
    { slug: 'gulu-net', provider: 'airtel' as const, plan: 'Weekly Unlimited', amount: 15000 },
    { slug: 'gulu-net', provider: 'mtn' as const, plan: 'Hourly', amount: 1000 },
  ]
  for (let i = 0; i < scenarios.length; i++) {
    const s = scenarios[i]
    try {
      await simulatePayment(s.slug, s.provider, phones[i % phones.length], s.amount, s.plan)
    } catch (err) {
      console.error(`  ✗ ${s.slug} ${s.plan}:`, err)
    }
  }
  console.log('\nSeed complete.')
  await db.$disconnect()
}

main().catch((err) => { console.error('Seed failed:', err); process.exit(1) })
