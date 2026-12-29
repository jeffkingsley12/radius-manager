import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/tenants/resolve?name=<input>
//
// Fuzzy tenant name resolution with weighted scoring.
//
// Scoring model (prevents wrong-tenant routing at scale):
//   exactSlug:   100  — input matches slug exactly
//   exactName:    90  — input matches name exactly (case-insensitive)
//   prefixSlug:   70  — slug starts with input
//   prefixName:   60  — name starts with input (case-insensitive)
//   containsSlug: 40  — slug contains input
//   containsName: 30  — name contains input (case-insensitive)
//
// Only returns a result if the top score ≥ 60 (prefix match or better).
// Below that threshold, returns 404 — prevents ambiguous partial matches
// from routing users to the wrong tenant.
//
// Rate limited: 10 requests per minute per IP (prevents enumeration abuse).
// Returns single tenant only — never a list.

// ─── Simple in-memory rate limiter ───────────────────────────────────────────
// Tracks requests per IP with a sliding window. In production, use Redis.
const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minute
const RATE_LIMIT_MAX = 10 // 10 requests per minute
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(ip)
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW })
    return true
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false
  }
  entry.count++
  return true
}

// ─── Scoring ─────────────────────────────────────────────────────────────────

const SCORE = {
  EXACT_SLUG: 100,
  EXACT_NAME: 90,
  PREFIX_SLUG: 70,
  PREFIX_NAME: 60,
  CONTAINS_SLUG: 40,
  CONTAINS_NAME: 30,
} as const

const MIN_SCORE = 60 // prefix match or better — below this, reject

interface ScoredTenant {
  id: string
  slug: string
  name: string
  status: string
  score: number
}

function scoreTenant(tenant: { id: string; slug: string; name: string; status: string }, input: string, slugified: string): ScoredTenant {
  let score = 0
  const nameLower = tenant.name.toLowerCase()
  const inputLower = input.toLowerCase()

  if (tenant.slug === slugified) {
    score = Math.max(score, SCORE.EXACT_SLUG)
  } else if (tenant.slug.startsWith(slugified)) {
    score = Math.max(score, SCORE.PREFIX_SLUG)
  } else if (tenant.slug.includes(slugified)) {
    score = Math.max(score, SCORE.CONTAINS_SLUG)
  }

  if (nameLower === inputLower) {
    score = Math.max(score, SCORE.EXACT_NAME)
  } else if (nameLower.startsWith(inputLower)) {
    score = Math.max(score, SCORE.PREFIX_NAME)
  } else if (nameLower.includes(inputLower)) {
    score = Math.max(score, SCORE.CONTAINS_NAME)
  }

  return { ...tenant, score }
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  // Rate limit check
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: 'Too many attempts. Please wait a minute and try again.' },
      { status: 429 },
    )
  }

  const name = req.nextUrl.searchParams.get('name')
  if (!name || name.trim().length < 2) {
    return NextResponse.json(
      { error: 'Enter at least 2 characters' },
      { status: 400 },
    )
  }

  const input = name.trim()
  const slugified = input.toLowerCase().replace(/\s+/g, '-')

  // Fetch candidates: all tenants whose slug or name contains the input.
  // In production with many tenants, use a full-text index or LIMIT.
  const candidates = await db.tenant.findMany({
    where: {
      OR: [
        { slug: { contains: slugified } },
        { name: { contains: input } },
      ],
    },
    select: { id: true, slug: true, name: true, status: true },
    take: 20, // cap candidates for performance
  })

  if (candidates.length === 0) {
    return NextResponse.json(
      { error: `ISP "${input}" not found. Check the name and try again.` },
      { status: 404 },
    )
  }

  // Score each candidate and pick the best
  const scored = candidates
    .map((t) => scoreTenant(t, input, slugified))
    .filter((t) => t.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 0) {
    return NextResponse.json(
      { error: `ISP "${input}" not found. Check the name and try again.` },
      { status: 404 },
    )
  }

  const best = scored[0]

  return NextResponse.json({
    tenant: {
      slug: best.slug,
      name: best.name,
      status: best.status,
    },
  })
}
