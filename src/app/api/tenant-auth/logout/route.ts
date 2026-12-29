import { NextResponse } from 'next/server'

// POST /api/tenant-auth/logout
// Stateless tokens can't be server-side revoked without a blocklist; the
// client just discards the token. Provided for API symmetry with login.
export async function POST() {
  return NextResponse.json({ ok: true })
}
