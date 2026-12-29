'use client'

import * as React from 'react'
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Eye,
  EyeOff,
  Info,
  LogOut,
  Phone,
  Timer,
  Users,
  Wifi,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Skeleton } from '@/components/ui/skeleton'
import { ThemeToggle } from '@/components/theme-toggle'

import {
  formatDateTime,
  formatCurrency,
  humanizeBytes,
  humanizeSeconds,
  type CurrencyConfig,
} from '@/components/dashboard/format'
import { ErrorAlert, EmptyState } from '@/components/dashboard/shared'
import { useApi } from '@/components/dashboard/use-api'
import { useCurrency } from '@/components/dashboard/currency-context'
import type { PortalConfig } from '@/components/dashboard/portal-branding-form'

import { ClientLogin } from './client-login'
import { authedFetch, usePortalAuth } from './use-portal-auth'

interface ClientPortalProps {
  slug: string
  onLoggedOut: () => void
}

interface ClientVoucher {
  code: string
  password: string | null
  planName: string
  radiusGroup: string
  amountUgx: number
  purchasedAt: string | null
  expiration: string | null
  isExpired: boolean
  sessionTimeoutSeconds: number | null
  dataLimitBytes: string | null
  simultaneousUse: number | null
}

interface VouchersResp {
  vouchers: ClientVoucher[]
  tenant: { slug: string; name: string }
}

interface PortalConfigResp {
  tenant: { slug: string; name: string }
  config: PortalConfig
}

export function ClientPortal({ slug, onLoggedOut }: ClientPortalProps) {
  const { session, loading, login, error, logout } = usePortalAuth('client', slug)
  const [vouchers, setVouchers] = React.useState<ClientVoucher[] | null>(null)
  const [vouchersError, setVouchersError] = React.useState<string | null>(null)

  const { data: portalData } = useApi<PortalConfigResp>(
    `/api/portal-config?tenant=${encodeURIComponent(slug)}`,
    [slug],
  )
  const portalConfig = portalData?.config
  const primaryColor = portalConfig?.primaryColor ?? '#059669'
  const footerText = portalConfig?.footerText ?? 'Powered by Hotspot Billing'
  const connectInstructions = portalConfig?.connectInstructions ?? ''
  const { currency } = useCurrency()

  React.useEffect(() => {
    if (!session || session.type !== 'client' || session.tenant.slug !== slug) {
      setVouchers(null)
      setVouchersError(null)
      return
    }
    let cancelled = false
    setVouchersError(null)
    authedFetch('/api/client/vouchers', session.token)
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as VouchersResp & {
          error?: string
        }
        if (!res.ok) {
          throw new Error(json.error ?? `Failed (${res.status})`)
        }
        return json
      })
      .then((data) => {
        if (cancelled) return
        setVouchers(data.vouchers ?? [])
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setVouchersError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [session, slug])

  if (loading) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <PortalSkeletonHeader />
        <main className="container mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-full max-w-md" />
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        </main>
        <PortalFooter tenantName="" footerText={footerText} />
      </div>
    )
  }

  if (!session || session.type !== 'client' || session.tenant.slug !== slug) {
    return <ClientLogin slug={slug} login={login} error={error} />
  }

  const tenantName = session.tenant.name
  const phone = session.phone ?? ''

  async function handleLogout() {
    await logout()
    toast.success('Signed out')
    onLoggedOut()
  }

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="container mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            {portalConfig?.logoDataUrl ? (
              <img
                src={portalConfig.logoDataUrl}
                alt={`${tenantName} logo`}
                className="max-h-9 w-auto object-contain"
                style={{ maxHeight: 36 }}
              />
            ) : (
              <div
                className="flex size-9 items-center justify-center rounded-lg shadow-sm"
                style={{ backgroundColor: primaryColor, color: '#ffffff' }}
              >
                <Wifi className="size-5" />
              </div>
            )}
            <div className="flex flex-col">
              <h1 className="text-foreground text-base font-semibold leading-tight sm:text-lg">
                {tenantName}
              </h1>
              <p className="text-muted-foreground text-xs">Client Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-muted-foreground hidden items-center gap-1.5 text-xs sm:flex">
              <Phone className="size-3.5" />
              <span className="font-mono">{phone}</span>
            </div>
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="gap-1.5"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {vouchersError ? (
          <ErrorAlert message={vouchersError} />
        ) : vouchers === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-56 w-full" />
            ))}
          </div>
        ) : vouchers.length === 0 ? (
          <Card>
            <CardContent className="p-0">
              <EmptyState
                icon={Wifi}
                title="You have no vouchers yet"
                description="Purchase a voucher via mobile money from the hotspot login page to get online."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {vouchers.map((v) => (
              <VoucherCard
                key={v.code}
                voucher={v}
                tenantName={tenantName}
                primaryColor={primaryColor}
                connectInstructions={connectInstructions}
                currency={currency}
              />
            ))}
          </div>
        )}
      </main>

      <PortalFooter tenantName={tenantName} footerText={footerText} />
    </div>
  )
}

// ─── Voucher card ────────────────────────────────────────────────────────────

function VoucherCard({
  voucher,
  tenantName,
  primaryColor,
  connectInstructions,
  currency,
}: {
  voucher: ClientVoucher
  tenantName: string
  primaryColor: string
  connectInstructions: string
  currency: CurrencyConfig
}) {
  const [showPassword, setShowPassword] = React.useState(false)
  const steps = connectInstructions
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <Card className="overflow-hidden">
      <div className="h-1.5" style={{ backgroundColor: primaryColor }} />
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-lg">{voucher.planName}</CardTitle>
            <CardDescription className="font-mono text-xs">
              {voucher.radiusGroup}
            </CardDescription>
          </div>
          {voucher.isExpired ? (
            <Badge variant="destructive" className="gap-1">
              <XCircle className="size-3" />
              Expired
            </Badge>
          ) : (
            <Badge
              className="gap-1 border-transparent"
              style={{
                backgroundColor: `${primaryColor}20`,
                color: primaryColor,
              }}
            >
              <CheckCircle2 className="size-3" />
              Active
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Voucher code */}
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
            Voucher code
          </span>
          <div className="flex items-center gap-2">
            <code className="bg-muted rounded-md px-3 py-2 font-mono text-lg font-bold tracking-wider">
              {voucher.code}
            </code>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => {
                navigator.clipboard?.writeText(voucher.code)
                toast.success('Voucher code copied')
              }}
              aria-label="Copy voucher code"
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Password */}
        {voucher.password ? (
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Password
            </span>
            <div className="flex items-center gap-2">
              <code className="bg-muted flex-1 truncate rounded-md px-3 py-2 font-mono text-sm">
                {showPassword ? voucher.password : '••••••••••••'}
              </code>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="size-3.5" />
                ) : (
                  <Eye className="size-3.5" />
                )}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                onClick={() => {
                  navigator.clipboard?.writeText(voucher.password!)
                  toast.success('Password copied')
                }}
                aria-label="Copy password"
              >
                <Copy className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Limits grid */}
        <div className="grid grid-cols-2 gap-3">
          <LimitChip
            icon={Database}
            label="Data limit"
            value={
              voucher.dataLimitBytes
                ? humanizeBytes(Number(voucher.dataLimitBytes))
                : '—'
            }
          />
          <LimitChip
            icon={Timer}
            label="Session"
            value={
              voucher.sessionTimeoutSeconds
                ? humanizeSeconds(voucher.sessionTimeoutSeconds)
                : '—'
            }
          />
          <LimitChip
            icon={CalendarClock}
            label="Expires"
            value={
              voucher.expiration
                ? formatDateTime(voucher.expiration)
                : '—'
            }
            danger={voucher.isExpired}
          />
          <LimitChip
            icon={CalendarDays}
            label="Purchased"
            value={
              voucher.purchasedAt
                ? formatDateTime(voucher.purchasedAt)
                : '—'
            }
          />
        </div>

        {/* Simultaneous-Use note */}
        {voucher.simultaneousUse !== null && voucher.simultaneousUse > 0 ? (
          <div className="text-muted-foreground flex items-center justify-between rounded-md border border-dashed px-3 py-1.5 text-xs">
            <span className="flex items-center gap-1.5">
              <Users className="size-3" />
              Devices
            </span>
            <span className="text-foreground font-medium">
              {voucher.simultaneousUse} at a time
            </span>
          </div>
        ) : null}

        {/* Amount paid */}
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>Amount paid</span>
          <span className="text-foreground font-medium">
            {formatCurrency(voucher.amountUgx, currency)}
          </span>
        </div>

        {/* Expired warning */}
        {voucher.isExpired ? (
          <Alert variant="destructive">
            <AlertTitle>Voucher expired</AlertTitle>
            <AlertDescription>
              This voucher is no longer valid. Purchase a new one from the
              hotspot login page.
            </AlertDescription>
          </Alert>
        ) : null}

        {/* How to connect */}
        {steps.length > 0 ? (
          <Accordion type="single" collapsible>
            <AccordionItem value="connect" className="border-0">
              <AccordionTrigger className="text-sm">
                <span className="flex items-center gap-1.5">
                  <Info className="size-3.5" />
                  How to connect
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <ol className="text-muted-foreground flex flex-col gap-2 text-sm">
                  {steps.map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="bg-muted text-foreground flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-medium">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        ) : null}
      </CardContent>
    </Card>
  )
}

function LimitChip({
  icon: Icon,
  label,
  value,
  danger,
}: {
  icon: React.ElementType
  label: string
  value: string
  danger?: boolean
}) {
  return (
    <div className="bg-muted/50 flex flex-col gap-1 rounded-lg px-3 py-2">
      <span className="text-muted-foreground flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide">
        <Icon className="size-3" />
        {label}
      </span>
      <span
        className={`text-sm font-medium ${danger ? 'text-destructive' : 'text-foreground'}`}
      >
        {value}
      </span>
    </div>
  )
}

// ─── Skeleton + footer ───────────────────────────────────────────────────────

function PortalSkeletonHeader() {
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
      <div className="container mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
    </header>
  )
}

function PortalFooter({
  tenantName,
  footerText,
}: {
  tenantName: string
  footerText: string
}) {
  return (
    <footer className="mt-auto border-t bg-background">
      <div className="container mx-auto flex max-w-5xl flex-col gap-1 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="text-muted-foreground">
          {tenantName} · Client Portal
        </span>
        <span className="text-muted-foreground">{footerText}</span>
      </div>
    </footer>
  )
}
