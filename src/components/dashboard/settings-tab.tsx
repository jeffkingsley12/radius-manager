'use client'

import * as React from 'react'
import {
  Building2,
  Coins,
  Loader2,
  Save,
  Settings as SettingsIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'

import { ErrorAlert } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import { formatCurrency } from './format'
import { NasManagement } from './nas-management'
import { RadiusAttributesView } from './radius-attributes-view'
import { PortalBrandingForm } from './portal-branding-form'
import { OperationalReference } from './operational-reference'

// ─── Types (mirror /api/settings response) ───────────────────────────────────

interface SettingsResp {
  settings: Record<string, string>
}

const DEFAULT_SETTINGS = {
  code: 'UGX',
  symbol: 'USh',
  locale: 'en-UG',
  position: 'after' as 'before' | 'after',
}

// ─── Component ───────────────────────────────────────────────────────────────

interface SettingsTabProps {
  tenant: string
}

export function SettingsTab({ tenant }: SettingsTabProps) {
  return (
    <div className="flex flex-col gap-6">
      <CurrencyCard />
      {tenant ? (
        <>
          <NasManagement tenant={tenant} />
          <RadiusAttributesView tenant={tenant} />
          <PortalBrandingForm tenant={tenant} />
        </>
      ) : (
        <NoTenantHint />
      )}
      <OperationalReference />
    </div>
  )
}

// ─── No-tenant hint (Cards B + C require a tenant) ───────────────────────────

function NoTenantHint() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SettingsIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
          Per-tenant settings
        </CardTitle>
        <CardDescription>
          NAS devices, RADIUS group attributes, and client portal branding are
          per-tenant — pick a tenant from the header switcher to manage them.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-muted/30 px-6 py-12 text-center">
          <Building2 className="text-muted-foreground size-7" />
          <p className="text-foreground text-sm font-medium">
            Select a tenant to manage its RADIUS &amp; portal settings
          </p>
          <p className="text-muted-foreground max-w-md text-xs">
            NAS devices, FreeRADIUS group attributes, and client portal
            branding are configured per tenant. Currency settings (above) are
            global.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Card A: Currency configuration ──────────────────────────────────────────

function CurrencyCard() {
  const { data, loading, error, refetch } = useApi<SettingsResp>(
    '/api/settings',
    [],
  )
  const { refetch: refetchCurrency } = useCurrency()

  // Local form state. Seeded from the server once data arrives.
  const [code, setCode] = React.useState(DEFAULT_SETTINGS.code)
  const [symbol, setSymbol] = React.useState(DEFAULT_SETTINGS.symbol)
  const [locale, setLocale] = React.useState(DEFAULT_SETTINGS.locale)
  const [position, setPosition] = React.useState<'before' | 'after'>(
    DEFAULT_SETTINGS.position,
  )
  const [submitting, setSubmitting] = React.useState(false)
  const [seeded, setSeeded] = React.useState(false)

  React.useEffect(() => {
    if (data && !seeded) {
      const s = data.settings ?? {}
      setCode(s['currency.code'] || DEFAULT_SETTINGS.code)
      setSymbol(s['currency.symbol'] || DEFAULT_SETTINGS.symbol)
      setLocale(s['currency.locale'] || DEFAULT_SETTINGS.locale)
      const p = s['currency.position']
      setPosition(
        p === 'before' || p === 'after' ? p : DEFAULT_SETTINGS.position,
      )
      setSeeded(true)
    }
  }, [data, seeded])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!code.trim() || !symbol.trim() || !locale.trim()) {
      toast.error('Currency code, symbol, and locale are all required.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          settings: {
            'currency.code': code.trim(),
            'currency.symbol': symbol.trim(),
            'currency.locale': locale.trim(),
            'currency.position': position,
          },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        settings?: Record<string, string>
        error?: string
      }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Currency settings saved', {
        description: `All dashboard amounts now display as ${formatCurrency(1500, {
          symbol,
          locale,
          position,
        })}.`,
      })
      // Refresh both the local fetch and the global currency context so
      // every dashboard tab updates its formatting immediately.
      refetch()
      refetchCurrency()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not save currency', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="size-4 text-emerald-600 dark:text-emerald-400" />
            Currency Configuration
          </CardTitle>
          <CardDescription>
            The currency symbol shown across the dashboard. Applies globally
            to all tenants — affects display only, not the underlying amounts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="size-4 text-emerald-600 dark:text-emerald-400" />
            Currency Configuration
          </CardTitle>
          <CardDescription>
            The currency symbol shown across the dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ErrorAlert message={error} />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Coins className="size-4 text-emerald-600 dark:text-emerald-400" />
          Currency Configuration
        </CardTitle>
        <CardDescription>
          The currency shown across the dashboard. Applies globally — affects
          display only, not the underlying amounts (which are stored as plain
          integers in the per-tenant billing DBs).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_auto]"
          onSubmit={handleSubmit}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cur-code">Currency code</Label>
              <Input
                id="cur-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="UGX"
                maxLength={8}
              />
              <span className="text-muted-foreground text-xs">
                ISO 4217-style code (UGX, KES, TZS, USD…)
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cur-symbol">Symbol</Label>
              <Input
                id="cur-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="USh"
                maxLength={10}
              />
              <span className="text-muted-foreground text-xs">
                Shown next to each amount.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cur-locale">Locale</Label>
              <Input
                id="cur-locale"
                value={locale}
                onChange={(e) => setLocale(e.target.value)}
                placeholder="en-UG"
                maxLength={16}
              />
              <span className="text-muted-foreground text-xs">
                BCP-47 tag controlling number grouping.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cur-position">Symbol position</Label>
              <Select
                value={position}
                onValueChange={(v) =>
                  setPosition(v === 'before' ? 'before' : 'after')
                }
              >
                <SelectTrigger id="cur-position">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="after">After amount · 1,500 USh</SelectItem>
                  <SelectItem value="before">Before amount · $1,500</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-muted-foreground text-xs">
                Where the symbol sits relative to the number.
              </span>
            </div>
          </div>

          {/* Live preview + save */}
          <div className="flex flex-col gap-3 lg:w-64">
            <div className="bg-muted/40 rounded-lg border p-4">
              <span className="text-muted-foreground text-[10px] font-medium uppercase tracking-wide">
                Live preview
              </span>
              <div className="mt-2 flex flex-col gap-1">
                <span className="text-foreground text-2xl font-semibold tabular-nums">
                  {formatCurrency(1500, { symbol, locale, position })}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {formatCurrency(50000, { symbol, locale, position })}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatCurrency(1234567, { symbol, locale, position })}
                </span>
              </div>
            </div>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="size-4" />
                  Save Currency
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
