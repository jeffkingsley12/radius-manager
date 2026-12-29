'use client'

import * as React from 'react'
import { Loader2, LogIn, Phone, Ticket, Users, Wifi } from 'lucide-react'
import { toast } from 'sonner'

import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useApi } from '@/components/dashboard/use-api'
import type { Tenant } from '@/components/dashboard/format'

// ─── Types ───────────────────────────────────────────────────────────────────

interface TenantListResp { tenants: Tenant[] }

// ─── Client Login Page (/client) ─────────────────────────────────────────────
//
// Completely separate from staff login. Customers enter:
//   - Phone number
//   - Voucher code (or password)
//
// The server identifies the tenant from the voucher code (looks up radcheck
// across all tenants) and redirects to the client portal. The customer never
// needs to know which ISP they're with.

export default function ClientLoginPage() {
  const [phone, setPhone] = React.useState('')
  const [voucher, setVoucher] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!phone.trim() || !voucher.trim()) {
      setError('Enter your phone number and voucher code')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      // Try client login — the API searches across tenants to find the voucher
      const res = await fetch('/api/client-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          voucher: voucher.trim().replace(/-/g, ''),
          tenantSlug: '_auto', // signal: search across all tenants
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Invalid phone number or voucher code')
        return
      }

      // The response includes the tenant slug — redirect to client portal
      toast.success('Login successful! Redirecting...')
      const tenantSlug = data.tenantSlug || data.tenant?.slug
      if (tenantSlug) {
        window.location.href = `/?client=${encodeURIComponent(tenantSlug)}`
      } else {
        // Fallback: if no slug returned, try the auto-resolve
        window.location.href = '/?client=auto'
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="container mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="bg-sky-600 text-white flex size-9 items-center justify-center rounded-lg">
              <Users className="size-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold">Customer Portal</h1>
              <p className="text-xs text-muted-foreground">View your vouchers and usage</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="text-xs text-muted-foreground hover:text-foreground">
              Staff login
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5 text-sky-600 dark:text-sky-400" />
              Customer Login
            </CardTitle>
            <CardDescription>
              Enter your phone number and voucher code to view your active vouchers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <div className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            ) : null}

            <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
              <div className="space-y-1.5">
                <Label htmlFor="client-phone">
                  <span className="flex items-center gap-1">
                    <Phone className="size-3" /> Phone number
                  </span>
                </Label>
                <Input
                  id="client-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0701234567"
                  className="font-mono"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="client-voucher">
                  <span className="flex items-center gap-1">
                    <Ticket className="size-3" /> Voucher code
                  </span>
                </Label>
                <Input
                  id="client-voucher"
                  value={voucher}
                  onChange={(e) => setVoucher(e.target.value)}
                  placeholder="ABCD-1234 or ABCD1234"
                  className="font-mono"
                />
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="bg-sky-600 text-white hover:bg-sky-600/90"
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
                Login
              </Button>
            </form>

            <p className="mt-4 text-xs text-muted-foreground text-center">
              Don&apos;t have a voucher? Contact your WiFi provider or an agent.
            </p>
          </CardContent>
        </Card>
      </main>

      <footer className="mt-auto border-t bg-background">
        <div className="container mx-auto flex max-w-5xl px-4 py-4 text-xs sm:px-6 lg:px-8">
          <span className="text-muted-foreground">Customer Portal · Hotspot Billing System</span>
        </div>
      </footer>
    </div>
  )
}
