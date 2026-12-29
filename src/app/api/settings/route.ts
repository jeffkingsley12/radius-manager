import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'

// Default settings — used when no Setting row exists for a key.
export const DEFAULT_SETTINGS = {
  'currency.code': 'UGX',
  'currency.symbol': 'USh',
  'currency.locale': 'en-UG',
  'currency.position': 'after', // before | after
} as const

export type SettingKey = keyof typeof DEFAULT_SETTINGS

// GET /api/settings — returns all settings, filling in defaults for missing keys.
export async function GET() {
  const rows = await db.setting.findMany()
  const map = new Map(rows.map((r) => [r.key, r.value]))
  const settings: Record<string, string> = {}
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    settings[k] = map.get(k) ?? DEFAULT_SETTINGS[k as SettingKey]
  }
  return NextResponse.json({ settings })
}

const patchSchema = z.object({
  settings: z.record(z.string(), z.string()),
})

// PATCH /api/settings — upsert multiple settings at once.
// Body: { settings: { "currency.code": "KES", "currency.symbol": "KSh", ... } }
export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const validKeys = new Set(Object.keys(DEFAULT_SETTINGS))
  for (const [k, v] of Object.entries(parsed.data.settings)) {
    if (!validKeys.has(k)) {
      return NextResponse.json(
        { error: `Unknown setting key: ${k}` },
        { status: 400 },
      )
    }
    await db.setting.upsert({
      where: { key: k },
      create: { key: k, value: v },
      update: { value: v },
    })
  }

  // Return the full updated settings map
  const rows = await db.setting.findMany()
  const map = new Map(rows.map((r) => [r.key, r.value]))
  const settings: Record<string, string> = {}
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    settings[k] = map.get(k) ?? DEFAULT_SETTINGS[k as SettingKey]
  }
  return NextResponse.json({ settings })
}
