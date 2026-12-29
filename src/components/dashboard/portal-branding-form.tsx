'use client'

import * as React from 'react'
import {
  ImageUp,
  Loader2,
  LogIn,
  Paintbrush,
  Phone,
  Save,
  Trash2,
  Wifi,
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
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'

import { ErrorAlert } from './shared'
import { useApi } from './use-api'

// ─── Types (mirror /api/portal-config response) ──────────────────────────────

export interface PortalConfig {
  logoDataUrl: string | null
  primaryColor: string
  welcomeHeading: string
  welcomeMessage: string
  connectInstructions: string
  footerText: string
}

interface PortalConfigResp {
  tenant: { slug: string; name: string }
  config: PortalConfig
}

const DEFAULT_PRIMARY = '#059669'
const MAX_LOGO_BYTES = 1_000_000 // 1 MB

const DEFAULT_CONNECT_INSTRUCTIONS =
  "1. Connect to the WiFi network.\n2. Open any website — you'll be redirected to the login page.\n3. Enter your voucher code as username and the password shown here.\n4. You're online!"

const DEFAULT_CONFIG: PortalConfig = {
  logoDataUrl: null,
  primaryColor: DEFAULT_PRIMARY,
  welcomeHeading: 'WiFi Voucher Portal',
  welcomeMessage:
    'Enter your phone number and voucher code to view your active vouchers.',
  connectInstructions: DEFAULT_CONNECT_INSTRUCTIONS,
  footerText: 'Powered by Hotspot Billing',
}

// ─── Component ───────────────────────────────────────────────────────────────

interface PortalBrandingFormProps {
  tenant: string
}

export function PortalBrandingForm({ tenant }: PortalBrandingFormProps) {
  const url = `/api/portal-config?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<PortalConfigResp>(url, [
    tenant,
  ])

  const config = data?.config

  // Local form state — seeded from the server once it loads.
  const [logoDataUrl, setLogoDataUrl] = React.useState<string | null>(null)
  const [primaryColor, setPrimaryColor] = React.useState(DEFAULT_PRIMARY)
  const [welcomeHeading, setWelcomeHeading] = React.useState(
    DEFAULT_CONFIG.welcomeHeading,
  )
  const [welcomeMessage, setWelcomeMessage] = React.useState(
    DEFAULT_CONFIG.welcomeMessage,
  )
  const [connectInstructions, setConnectInstructions] = React.useState(
    DEFAULT_CONFIG.connectInstructions,
  )
  const [footerText, setFooterText] = React.useState(DEFAULT_CONFIG.footerText)
  const [logoError, setLogoError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [seeded, setSeeded] = React.useState(false)

  // When the server data arrives, seed local state once.
  React.useEffect(() => {
    if (config && !seeded) {
      setLogoDataUrl(config.logoDataUrl)
      setPrimaryColor(config.primaryColor || DEFAULT_PRIMARY)
      setWelcomeHeading(config.welcomeHeading || DEFAULT_CONFIG.welcomeHeading)
      setWelcomeMessage(config.welcomeMessage || DEFAULT_CONFIG.welcomeMessage)
      setConnectInstructions(
        config.connectInstructions || DEFAULT_CONFIG.connectInstructions,
      )
      setFooterText(config.footerText || DEFAULT_CONFIG.footerText)
      setSeeded(true)
    }
  }, [config, seeded])

  // Re-seed when the tenant changes so the form reflects the newly-selected
  // tenant's branding.
  React.useEffect(() => {
    setSeeded(false)
  }, [tenant])

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-selecting the same file later
    if (!file) return
    setLogoError(null)
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError(
        `Logo is ${(file.size / 1000).toFixed(0)} KB — max size is 1 MB.`,
      )
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === 'string') {
        setLogoDataUrl(result)
      }
    }
    reader.onerror = () => {
      setLogoError('Could not read the selected file. Try a different image.')
    }
    reader.readAsDataURL(file)
  }

  function handleRemoveLogo() {
    setLogoDataUrl(null)
    setLogoError(null)
  }

  // Normalize the hex color: ensure leading #, 6 hex chars. If the user types
  // "059669" we add the "#".
  function normalizeHex(raw: string): string {
    let v = raw.trim()
    if (!v) return DEFAULT_PRIMARY
    if (!v.startsWith('#')) v = `#${v}`
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) return primaryColor // keep previous
    return v.toLowerCase()
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (welcomeHeading.length > 200) {
      toast.error('Welcome heading must be 200 characters or fewer.')
      return
    }
    if (welcomeMessage.length > 1000) {
      toast.error('Welcome message must be 1000 characters or fewer.')
      return
    }
    if (connectInstructions.length > 2000) {
      toast.error('Connection instructions must be 2000 characters or fewer.')
      return
    }
    if (footerText.length > 200) {
      toast.error('Footer text must be 200 characters or fewer.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/portal-config', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenantSlug: tenant,
          logoDataUrl,
          primaryColor,
          welcomeHeading,
          welcomeMessage,
          connectInstructions,
          footerText,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        config?: PortalConfig
        error?: string
      }
      if (!res.ok || !json.config) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Portal branding saved', {
        description: `${data?.tenant.name ?? tenant} — clients will see the new branding on next visit.`,
      })
      refetch()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not save branding', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Paintbrush className="size-4 text-emerald-600 dark:text-emerald-400" />
            Client Portal Branding
          </CardTitle>
          <CardDescription>
            Customize the client-facing portal: logo, colors, welcome copy,
            connection instructions, footer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
            <Skeleton className="h-80 w-full" />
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
            <Paintbrush className="size-4 text-emerald-600 dark:text-emerald-400" />
            Client Portal Branding
          </CardTitle>
          <CardDescription>
            Customize the client-facing portal: logo, colors, welcome copy,
            connection instructions, footer.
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
          <Paintbrush className="size-4 text-emerald-600 dark:text-emerald-400" />
          Client Portal Branding
        </CardTitle>
        <CardDescription>
          Customize the client-facing portal for{' '}
          <span className="text-foreground font-medium">
            {data?.tenant.name ?? tenant}
          </span>
          . Logo, colors, welcome copy, connection instructions, and footer
          text all live here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          onSubmit={handleSubmit}
        >
          {/* ─── Left: form fields ─── */}
          <div className="flex flex-col gap-5">
            {/* Logo */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-logo">Logo</Label>
              <div className="flex items-center gap-3">
                <div className="bg-muted/50 flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt="Logo preview"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <Wifi className="text-muted-foreground size-6" />
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="pb-logo"
                      className="bg-background hover:bg-accent hover:text-accent-foreground inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors"
                    >
                      <ImageUp className="size-4" />
                      Upload logo
                    </label>
                    <input
                      id="pb-logo"
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      onChange={handleLogoChange}
                      className="sr-only"
                    />
                    {logoDataUrl ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 h-9 gap-1.5"
                        onClick={handleRemoveLogo}
                      >
                        <Trash2 className="size-4" />
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <span className="text-muted-foreground text-xs">
                    PNG / JPG / SVG · max 1 MB. Stored as a base64 data URL.
                  </span>
                </div>
              </div>
              {logoError ? (
                <span className="text-destructive text-xs">{logoError}</span>
              ) : null}
            </div>

            {/* Primary color */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-color">Primary color</Label>
              <div className="flex items-center gap-2">
                <input
                  id="pb-color"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="size-9 cursor-pointer rounded-md border bg-background p-1"
                  aria-label="Primary color picker"
                />
                <Input
                  value={primaryColor}
                  onChange={(e) =>
                    setPrimaryColor(normalizeHex(e.target.value))
                  }
                  className="font-mono w-32"
                  placeholder="#059669"
                  aria-label="Primary color hex value"
                />
                <span className="text-muted-foreground text-xs">
                  Used for buttons and accents.
                </span>
              </div>
            </div>

            {/* Welcome heading */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-heading">Welcome heading</Label>
              <Input
                id="pb-heading"
                value={welcomeHeading}
                onChange={(e) => setWelcomeHeading(e.target.value)}
                maxLength={200}
                placeholder="WiFi Voucher Portal"
              />
              <span className="text-muted-foreground text-xs">
                {welcomeHeading.length}/200
              </span>
            </div>

            {/* Welcome message */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-message">Welcome message</Label>
              <Textarea
                id="pb-message"
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Enter your phone number and voucher code…"
              />
              <span className="text-muted-foreground text-xs">
                {welcomeMessage.length}/1000
              </span>
            </div>

            {/* Connection instructions */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-instructions">Connection instructions</Label>
              <Textarea
                id="pb-instructions"
                value={connectInstructions}
                onChange={(e) => setConnectInstructions(e.target.value)}
                maxLength={2000}
                rows={5}
                placeholder={DEFAULT_CONNECT_INSTRUCTIONS}
                className="font-mono text-xs"
              />
              <span className="text-muted-foreground text-xs">
                {connectInstructions.length}/2000 · one step per line — shown
                in each voucher&rsquo;s &ldquo;How to connect&rdquo; section.
              </span>
            </div>

            {/* Footer text */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pb-footer">Footer text</Label>
              <Input
                id="pb-footer"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                maxLength={200}
                placeholder="Powered by Hotspot Billing"
              />
              <span className="text-muted-foreground text-xs">
                {footerText.length}/200
              </span>
            </div>

            <div className="flex justify-end">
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
                    Save Branding
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* ─── Right: live preview ─── */}
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Live preview
            </span>
            <PortalPreview
              logoDataUrl={logoDataUrl}
              primaryColor={primaryColor}
              welcomeHeading={welcomeHeading}
              welcomeMessage={welcomeMessage}
              footerText={footerText}
            />
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

// ─── Live preview ────────────────────────────────────────────────────────────

function PortalPreview({
  logoDataUrl,
  primaryColor,
  welcomeHeading,
  welcomeMessage,
  footerText,
}: {
  logoDataUrl: string | null
  primaryColor: string
  welcomeHeading: string
  welcomeMessage: string
  footerText: string
}) {
  return (
    <div className="bg-muted/30 overflow-hidden rounded-lg border">
      <div className="bg-background flex aspect-[9/16] max-h-[640px] flex-col">
        {/* Top accent bar */}
        <div
          className="h-1 w-full"
          style={{ backgroundColor: primaryColor }}
          aria-hidden
        />
        {/* Body */}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          {logoDataUrl ? (
            <img
              src={logoDataUrl}
              alt="Logo preview"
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
          <h3 className="text-foreground text-lg font-semibold leading-tight">
            {welcomeHeading || 'WiFi Voucher Portal'}
          </h3>
          <p className="text-muted-foreground max-w-xs text-xs leading-relaxed">
            {welcomeMessage ||
              'Enter your phone number and voucher code to view your active vouchers.'}
          </p>

          {/* Mock sign-in card */}
          <div className="bg-card mt-3 w-full max-w-xs rounded-lg border p-3 text-left shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <LogIn className="size-3.5" style={{ color: primaryColor }} />
              Sign in
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              <div className="relative">
                <Phone
                  className="text-muted-foreground pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2"
                />
                <div className="bg-muted/60 h-7 rounded border pl-6 text-[10px] leading-7 text-transparent">
                  .
                </div>
              </div>
              <div className="bg-muted/60 h-7 rounded border text-[10px] leading-7">
                {' '}
                XXXX-XXXX
              </div>
              <div
                className="mt-1 flex h-7 items-center justify-center rounded text-[10px] font-medium text-white"
                style={{ backgroundColor: primaryColor }}
              >
                Sign in
              </div>
            </div>
          </div>
        </div>
        {/* Footer */}
        <div className="border-t px-4 py-2 text-center">
          <span className="text-muted-foreground text-[10px]">
            {footerText || 'Powered by Hotspot Billing'}
          </span>
        </div>
      </div>
    </div>
  )
}
