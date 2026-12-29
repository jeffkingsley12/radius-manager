import { NextRequest, NextResponse } from 'next/server'
import { backfillStaffIndex, backfillClientIndex } from '@/lib/auth-sync'

// POST /api/auth-backfill
// One-time endpoint to populate StaffIndex + ClientIndex from existing data.
// After running this, all future logins use the index for O(1) resolution.
export async function POST(req: NextRequest) {
  const staff = await backfillStaffIndex()
  const clients = await backfillClientIndex()
  return NextResponse.json({
    ok: true,
    staffIndex: staff,
    clientIndex: clients,
    message: `Backfilled ${staff.operators} operators, ${staff.agents} agents, ${clients} client vouchers into the auth index.`,
  })
}
