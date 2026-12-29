import { randomBytes } from 'node:crypto'
import { db } from './db'

// Cryptographically secure voucher generator.
//
// Uses crypto.randomBytes (not Math.random) and a Crockford-base32-ish
// alphabet with visually ambiguous characters removed (no 0/O, 1/I/L, U to
// avoid accidental profanity). Vouchers get read and typed by humans off a
// printed receipt, so legibility matters as much as entropy.
//
// 8 chars from a 29-symbol alphabet = ~39 bits of entropy (~550B combos).
// Collision probability is negligible but we check against existing usernames
// anyway and retry with a fresh code on the rare hit.

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWZ23456789' // 29 chars, no 0/O/1/I/L/U
const CODE_LENGTH = 8
const MAX_RETRIES = 5

function randomCode(): string {
  const bytes = randomBytes(CODE_LENGTH)
  let out = ''
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length]
  }
  return out
}

export function formatVoucher(code: string): string {
  // XXXX-XXXX for readability on printed receipts
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export function generateVoucherCode(): string {
  return randomCode()
}

// Generate a voucher code that doesn't collide with any existing radcheck
// username across all tenants (voucher usernames are globally unique — see
// architecture notes in provision.ts).
export async function generateUniqueVoucherCode(): Promise<string> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const code = randomCode()
    const existing = await db.radCheck.findFirst({
      where: { username: code },
      select: { id: true },
    })
    if (!existing) return code
  }
  throw new Error(
    `Failed to generate a unique voucher code after ${MAX_RETRIES} attempts`,
  )
}

// Generate a random password for the voucher's Cleartext-Password check.
// Longer and fuller charset than the voucher code itself — this is never
// typed by a human, it's only stored in radcheck and read by FreeRADIUS.
export function generateVoucherPassword(): string {
  return randomBytes(12).toString('base64url').slice(0, 16)
}
