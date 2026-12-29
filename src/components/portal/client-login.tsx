'use client'

import * as React from 'react'
import { ArrowLeft, Loader2, LogIn, Phone, Ticket, Wifi } from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'

import { useApi } from '@/components/dashboard/use-api'
import type { Tenant } from '@/components/dashboard/format'
import type { PortalConfig } from '@/components/dashboard/portal-branding-form'

interface ClientLoginProps {
  slug: string
  login: (credentials: Record<string, string>) => Promise<void>
  error: string | null
}

interface PortalConfigResp {
  tenant: { slug: string; name: string }
  config: PortalConfig
}

// Format a raw voucher string as XXXX-XXXX while typing. Strips anything
// non-alphanumeric, uppercases, then inserts a hyphen after position 4.
function formatVoucherInput(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8)
  if (cleaned.length <= 4) return cleaned
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`
}

export function ClientLogin({ slug, login, error }: ClientLoginProps) {
  const { data: tenantsData, loading: tenantsLoading } = useApi<{
    tenants: Tenant[]
  }>('/api/tenants', [])
  const tenantName =
    tenantsData?.tenants.find((t) => t.slug === slug)?.name ?? slug

  // Fetch the portal branding so the login screen reflects the operator's
  // configured logo / heading / message / colors.
  const { data: portalData, loading: portalLoading } = useApi<PortalConfigResp>(
    `/api/portal-config?tenant=${encodeURIComponent(slug)}`,
    [slug],
  )
  const config = portalData?.config
  const primaryColor = config?.primaryColor ?? '#059669'
  const welcomeHeading = config?.welcomeHeading ?? 'WiFi Voucher Portal'
  const welcomeMessage =
    config?.welcomeMessage ??
    'Enter your phone number and voucher code to view your active vouchers.'
  const footerText = config?.footerText ?? 'Powered by Hotspot Billing'

  const [phone, setPhone] = React.useState('')
  const [code, setCode] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (phone.trim().length < 8) {
      toast.error('Enter a valid phone number.')
      return
    }
    // Strip the display hyphen before sending — the backend matches the raw
    // 8-char form, but tolerates formatted input too.
    const rawCode = code.replace(/[^A-Za-z0-9]/g, '')
    if (rawCode.length < 4) {
      toast.error('Enter your voucher code.')
      return
    }
    setSubmitting(true)
    try {
      await login({ phone: phone.trim(), voucherCode: rawCode })
      toast.success('Signed in', {
        description: `Welcome back to ${tenantName}.`,
      })
      // No onLoggedIn callback — the lifted hook state change in the parent
      // ClientPortal triggers the re-render to the vouchers view.
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Sign-in failed', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            {config?.logoDataUrl ? (
              <img
                src={config.logoDataUrl}
                alt={`${tenantName} logo`}
                className="max-h-16 w-auto object-contain"
                style={{ maxHeight: 64 }}
              />
            ) : (
              <div
                className="flex size-12 items-center justify-center rounded-xl shadow-sm"
                style={{ backgroundColor: primaryColor, color: '#ffffff' }}
              >
                <Wifi className="size-6" />
              </div>
            )}
            {tenantsLoading || portalLoading ? (
              <Skeleton className="h-5 w-48" />
            ) : (
              <h1 className="text-foreground text-xl font-semibold">
                {welcomeHeading}
              </h1>
            )}
            <p className="text-muted-foreground text-sm">{welcomeMessage}</p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <LogIn
                  className="size-4"
                  style={{ color: primaryColor }}
                />
                Sign in
              </CardTitle>
              <CardDescription>
                Your voucher code is your password.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={handleSubmit}
                id="client-login-form"
              >
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cl-phone">Phone number</Label>
                  <div className="relative">
                    <Phone className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      id="cl-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      autoFocus
                      className="pl-9"
                      placeholder="2567XXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cl-code">Voucher code</Label>
                  <div className="relative">
                    <Ticket className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      id="cl-code"
                      inputMode="text"
                      className="pl-9 font-mono tracking-widest"
                      placeholder="XXXX-XXXX"
                      value={code}
                      onChange={(e) =>
                        setCode(formatVoucherInput(e.target.value))
                      }
                      disabled={submitting}
                    />
                  </div>
                </div>

                {error ? (
                  <Alert variant="destructive">
                    <AlertTitle>Sign-in failed</AlertTitle>
                    <AlertDescription>
                      No voucher found for this phone number and code.
                    </AlertDescription>
                  </Alert>
                ) : null}

                <Button
                  type="submit"
                  form="client-login-form"
                  disabled={submitting}
                  style={{ backgroundColor: primaryColor, color: '#ffffff' }}
                  className="hover:opacity-90"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Signing in…
                    </>
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>
            </CardContent>
            <CardFooter className="flex flex-col items-start gap-2">
              <a
                href="/"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                Back
              </a>
              <p className="text-muted-foreground text-xs">
                Don&apos;t have a voucher? Purchase one via mobile money from
                the hotspot login page.
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>

      <PortalFooter tenantName={tenantName} footerText={footerText} />
    </div>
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
      <div className="container mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="text-muted-foreground">
          {tenantName} · Client Portal
        </span>
        <span className="text-muted-foreground">{footerText}</span>
      </div>
    </footer>
  )
}
