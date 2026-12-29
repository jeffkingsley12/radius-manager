import { format, parseISO } from 'date-fns'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Tenant {
  id: string
  slug: string
  name: string
  status: string
  contactEmail: string | null
  dbFile: string
  createdAt: string
  _count?: { nasIps: number }
  nasIps?: { ip: string; label: string | null }[]
}

export interface Plan {
  id: string
  name: string
  priceUgx: number
  radiusGroup: string
  sessionTimeoutSeconds: number
  dataLimitBytes: string
  validitySeconds: number
  simultaneousUse: number | null
  active: boolean
  createdAt?: string
  updatedAt?: string
  orderCount?: number
}

export interface Voucher {
  id: string
  code: string
  phone: string
  planName: string
  radiusGroup: string
  provider: 'mtn' | 'airtel' | string
  amountUgx: number
  purchasedAt: string | null
  expiration: string | null
}

export interface Order {
  id: string
  transactionId: string
  phone: string
  planName: string
  radiusGroup: string
  status: 'pending' | 'completed' | 'failed' | string
  voucher: string | null
  provider: 'mtn' | 'airtel' | string | null
  amountUgx: number | null
  createdAt: string
  completedAt: string | null
}

export interface Payment {
  id: string
  transactionId: string
  phone: string
  voucher: string
  amountUgx: number
  status: 'completed' | 'refunded' | string
  provider: 'mtn' | 'airtel' | string
  createdAt: string
}

export interface Stats {
  tenant: { slug: string; name: string }
  totalRevenueUgx: number
  completedOrders: number
  pendingOrders: number
  failedOrders: number
  activeVouchers: number
  activePlans: number
  accountingRecords: number
  revenueByDay: { date: string; revenue: number }[]
}

// ─── Formatting helpers ──────────────────────────────────────────────────────

export interface CurrencyConfig {
  symbol: string
  locale: string
  position: 'before' | 'after'
}

// Default UGX config — used when no currency is configured (backward compat
// with the original `formatUgx` behaviour) and as the fallback while the
// currency settings load.
export const DEFAULT_CURRENCY: CurrencyConfig = {
  symbol: 'USh',
  locale: 'en-UG',
  position: 'after',
}

// Format a number using the configured currency. If no currency is passed,
// falls back to UGX defaults (symbol "USh", locale "en-UG", position "after")
// so existing callers that just do formatCurrency(amount) keep working.
//
// Examples:
//   formatCurrency(1500, { symbol: 'USh', locale: 'en-UG', position: 'after' })
//     → "1,500 USh"
//   formatCurrency(1500, { symbol: '$',  locale: 'en-US', position: 'before' })
//     → "$1,500"
export function formatCurrency(
  amount: number,
  currency?: Partial<CurrencyConfig>,
): string {
  const cfg: CurrencyConfig = { ...DEFAULT_CURRENCY, ...(currency ?? {}) }
  const grouped = Number(amount).toLocaleString(cfg.locale)
  return cfg.position === 'before'
    ? `${cfg.symbol}${grouped}`
    : `${grouped} ${cfg.symbol}`
}

// Compact version for chart axes: "1.5k" / "2.3M" — currency-agnostic so the
// axis stays short regardless of which symbol is configured.
export function formatCurrencyCompact(amount: number): string {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `${Math.round(amount / 1_000)}k`
  return String(amount)
}

// Legacy alias kept for backward compatibility — calls formatCurrency with
// UGX defaults (so "UGX 1,500" stays the same as before). New code should
// prefer formatCurrency(amount, useCurrency()) so it respects the configured
// currency.
export function formatUgx(amount: number): string {
  return formatCurrency(amount, { symbol: 'UGX', locale: 'en-UG', position: 'before' })
}

// Legacy alias for the compact formatter. New code should prefer
// formatCurrencyCompact.
export function formatUgxCompact(amount: number): string {
  return formatCurrencyCompact(amount)
}

// "1h", "24h" → "1h"; 86400 → "1d"; 604800 → "1w"; falls back to "<1m" / "Xm".
export function humanizeSeconds(seconds: number): string {
  if (seconds <= 0) return '—'
  const minute = 60
  const hour = 60 * minute
  const day = 24 * hour
  const week = 7 * day
  if (seconds >= week) {
    const w = seconds / week
    return `${Number.isInteger(w) ? w : w.toFixed(1)}w`
  }
  if (seconds >= day) {
    const d = seconds / day
    return `${Number.isInteger(d) ? d : d.toFixed(1)}d`
  }
  if (seconds >= hour) {
    const h = seconds / hour
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h`
  }
  if (seconds >= minute) {
    const m = Math.round(seconds / minute)
    return `${m}m`
  }
  return `${seconds}s`
}

// Bytes → human-readable using 1024 base: "500MB", "2GB", "10GB".
export function humanizeBytes(bytes: number | string): string {
  const n = typeof bytes === 'string' ? Number(bytes) : bytes
  if (!Number.isFinite(n) || n <= 0) return '—'
  const KB = 1024
  const MB = KB * 1024
  const GB = MB * 1024
  const TB = GB * 1024
  if (n >= TB) return `${(n / TB).toFixed(2)}TB`
  if (n >= GB) return `${(n / GB).toFixed(n % GB === 0 ? 0 : 2)}GB`
  if (n >= MB) return `${Math.round(n / MB)}MB`
  if (n >= KB) return `${Math.round(n / KB)}KB`
  return `${n}B`
}

// Format an 8-char voucher code as XXXX-XXXX (or leave longer codes untouched).
export function formatVoucherCode(code: string): string {
  if (!code) return '—'
  if (code.length === 8) return `${code.slice(0, 4)}-${code.slice(4)}`
  if (code.length > 8 && !code.includes('-')) {
    return `${code.slice(0, 4)}-${code.slice(4, 8)}`
  }
  return code
}

// Format a date string (ISO) as "MMM d, yyyy HH:mm".
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    const d = typeof iso === 'string' ? parseISO(iso) : new Date(iso)
    if (Number.isNaN(d.getTime())) return '—'
    return format(d, 'MMM d, yyyy HH:mm')
  } catch {
    return '—'
  }
}

// Short "Mon DD" format for the revenue chart axis.
export function formatShortDate(iso: string): string {
  try {
    const d = parseISO(iso)
    if (Number.isNaN(d.getTime())) return iso
    return format(d, 'MMM d')
  } catch {
    return iso
  }
}

// Truncate a long transaction id for table display, preserving the prefix.
export function truncateId(id: string, head = 10, tail = 4): string {
  if (!id) return '—'
  if (id.length <= head + tail + 1) return id
  return `${id.slice(0, head)}…${id.slice(-tail)}`
}
