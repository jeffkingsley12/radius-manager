# radius-manager

A multi-tenant RADIUS and ISP hotspot management platform built with Next.js, TypeScript, Prisma, and Caddy.

## Key Capabilities

- **Dual-Schema Multi-Tenant Isolation:** Master platform database (`prisma/schema.prisma`) paired with isolated per-tenant SQLite databases (`prisma/tenant-schema.prisma`).
- **RADIUS & NAS Provisioning:** Router/NAS management, custom RADIUS attributes, and voucher provisioning (`src/lib/radius/provision.ts`).
- **Mobile Money Billing:** Modular payment provider integrations for **MTN MoMo** and **Airtel Money** (`src/lib/providers/`).
- **Voucher, Plan & Credit Lifecycle:** Hotspot plans, batch voucher generation, operator credits, and monitoring dashboards.
- **Role-Scoped Portals:** Dedicated routes for platform admins (`/admin`), tenant operators (`/t`), sales agents, and end-user hotspot clients (`/client`).
- **Reverse Proxy Ready:** Ships with a `Caddyfile` for clean production routing.

## Tech Stack

- **Framework:** Next.js 16, React 19, TypeScript
- **Data:** Prisma 6 (master + per-tenant schemas), SQLite
- **UI:** Tailwind CSS 4, Radix / shadcn UI, Lucide icons, Recharts
- **State & Forms:** Zustand, TanStack Query & Table, React Hook Form, Zod
- **Proxy:** Caddy

## Quick Start

```bash
cp .env.example .env
npm install          # or: bun install
npm run db:generate
npm run db:push
npm run dev
```

## License

MIT License — see [LICENSE](LICENSE) for details.
