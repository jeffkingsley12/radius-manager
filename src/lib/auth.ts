import { scrypt as scryptCb, randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>

const KEYLEN = 64
const SCRYPT_N = 16384 // ~100ms per hash — appropriate for interactive login
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days
const SECRET =
  process.env.WEBHOOK_SECRET ?? 'dev-webhook-shared-secret-change-me'

// ─── Password hashing (scrypt) ───────────────────────────────────────────────
// No bcrypt dependency — Node's built-in scrypt is production-grade and avoids
// native compilation issues. Format: "<saltHex>:<hashHex>".

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = await scrypt(password, salt, KEYLEN)
  return `${salt}:${hash.toString('hex')}`
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [salt, hashHex] = stored.split(':')
  if (!salt || !hashHex) return false
  const hash = await scrypt(password, salt, KEYLEN)
  const expected = Buffer.from(hashHex, 'hex')
  // timingSafeEqual requires equal-length buffers
  if (hash.length !== expected.length) return false
  return timingSafeEqual(hash, expected)
}

// ─── Session tokens (HMAC-signed JWT-like) ───────────────────────────────────
// token = base64url(payloadJson) + "." + base64url(hmacSHA256(payloadJson, SECRET))
// No jwt dependency needed — this is a minimal signed-token scheme. The HMAC
// guarantees integrity; we trust the payload once the signature verifies.

export interface TokenPayload {
  type: 'tenant' | 'client'
  tenantId: string
  tenantSlug: string
  // tenant token fields
  email?: string
  name?: string
  role?: string
  // client token fields
  phone?: string
  exp: number // unix seconds
}

function b64url(input: string | Buffer): string {
  const b = typeof input === 'string' ? Buffer.from(input) : input
  return b.toString('base64url')
}

function b64urlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url')
}

export function createToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  }
  const payloadJson = JSON.stringify(full)
  const payloadB64 = b64url(payloadJson)
  const sig = createHmac('sha256', SECRET).update(payloadB64).digest()
  const sigB64 = b64url(sig)
  return `${payloadB64}.${sigB64}`
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payloadB64, sigB64] = parts

  // Verify signature
  const expectedSig = createHmac('sha256', SECRET).update(payloadB64).digest()
  const providedSig = b64urlDecode(sigB64)
  if (expectedSig.length !== providedSig.length) return null
  if (!timingSafeEqual(expectedSig, providedSig)) return null

  // Decode payload
  try {
    const payload = JSON.parse(
      b64urlDecode(payloadB64).toString('utf8'),
    ) as TokenPayload
    // Check expiry
    if (payload.exp < Math.floor(Date.now() / 1000)) return null
    return payload
  } catch {
    return null
  }
}

// Extract token from an HTTP request. Checks the Authorization header first
// (Bearer scheme), then falls back to a cookie for flexibility.
export function extractToken(req: Request, cookieName = 'hotspot-session'): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) {
    return auth.slice(7)
  }
  const cookie = req.headers.get('cookie') ?? ''
  for (const c of cookie.split(';')) {
    const [k, ...v] = c.trim().split('=')
    if (k === cookieName && v.length > 0) return v.join('=')
  }
  return null
}
