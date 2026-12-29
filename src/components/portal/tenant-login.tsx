'use client'

import * as React from 'react'
import { ArrowLeft, Loader2, Lock, Mail, ShieldCheck, Wifi } from 'lucide-react'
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

interface TenantLoginProps {
  slug: string
  login: (credentials: Record<string, string>) => Promise<void>
  error: string | null
}

export function TenantLogin({ slug, login, error }: TenantLoginProps) {
  // Fetch tenant list to look up the human-friendly name for this slug.
  const { data, loading } = useApi<{ tenants: Tenant[] }>('/api/tenants', [])
  const tenantName =
    data?.tenants.find((t) => t.slug === slug)?.name ?? slug

  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      toast.error('Enter your email and password.')
      return
    }
    setSubmitting(true)
    try {
      await login({ email: email.trim(), password })
      toast.success('Signed in', {
        description: `Operator session started for ${tenantName}.`,
      })
      // No onLoggedIn callback needed — the lifted hook state change in the
      // parent TenantPortal triggers the re-render to the dashboard view.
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
            <div className="bg-emerald-600 text-white flex size-12 items-center justify-center rounded-xl shadow-sm dark:bg-emerald-500 dark:text-emerald-950">
              <Wifi className="size-6" />
            </div>
            {loading ? (
              <Skeleton className="h-5 w-48" />
            ) : (
              <h1 className="text-foreground text-xl font-semibold">
                {tenantName}{' '}
                <span className="text-muted-foreground font-normal">
                  Operator Login
                </span>
              </h1>
            )}
            <p className="text-muted-foreground text-sm">
              Manage plans, vouchers, payments and orders for your hotspot
              tenants.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                Sign in
              </CardTitle>
              <CardDescription>
                Use the operator credentials issued for this tenant.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={handleSubmit}
                id="tenant-login-form"
              >
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tl-email">Email</Label>
                  <div className="relative">
                    <Mail className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      id="tl-email"
                      type="email"
                      autoComplete="email"
                      autoFocus
                      className="pl-9"
                      placeholder="ops@example.co.ug"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tl-password">Password</Label>
                  <div className="relative">
                    <Lock className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      id="tl-password"
                      type="password"
                      autoComplete="current-password"
                      className="pl-9"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>

                {error ? (
                  <Alert variant="destructive">
                    <AlertTitle>Sign-in failed</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}

                <Button
                  type="submit"
                  form="tenant-login-form"
                  disabled={submitting}
                  className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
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
                Back to admin
              </a>
              <p className="text-muted-foreground text-xs">
                Demo: see seed output for credentials.
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>

      <PortalFooter />
    </div>
  )
}

function PortalFooter() {
  return (
    <footer className="mt-auto border-t bg-background">
      <div className="container mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="text-muted-foreground">
          Hotspot Billing · Operator Portal
        </span>
        <span className="text-muted-foreground">
          Per-tenant SQLite · RADIUS-enforced
        </span>
      </div>
    </footer>
  )
}
