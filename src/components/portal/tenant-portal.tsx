'use client'

import * as React from 'react'
import {
  BarChart3,
  BarChart2,
  CreditCard,
  Layers,
  LogOut,
  Network,
  Receipt,
  Ticket,
  Users,
  Wifi,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ThemeToggle } from '@/components/theme-toggle'

import { OverviewTab } from '@/components/dashboard/overview-tab'
import { PlansTab } from '@/components/dashboard/plans-tab'
import { VouchersTab } from '@/components/dashboard/vouchers-tab'
import { OrdersTab } from '@/components/dashboard/orders-tab'
import { PaymentsTab } from '@/components/dashboard/payments-tab'
import { ReportsTab } from '@/components/dashboard/reports-tab'
import { NasManagement } from '@/components/dashboard/nas-management'
import { AgentsTab } from '@/components/dashboard/agents-tab'

import { TenantLogin } from './tenant-login'
import { usePortalAuth } from './use-portal-auth'

interface TenantPortalProps {
  slug: string
  onLoggedOut: () => void
}

export function TenantPortal({ slug, onLoggedOut }: TenantPortalProps) {
  // Single source of truth for the auth session. The login form below
  // receives `login`/`error` as props so a successful login updates THIS
  // hook's state and triggers the re-render to the dashboard view.
  const { session, loading, login, error, logout } = usePortalAuth('tenant', slug)
  const [activeTab, setActiveTab] = React.useState('overview')

  // Loading screen while we validate the stored token against /me.
  if (loading) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <PortalSkeletonHeader />
        <main className="container mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-full max-w-md" />
            <Skeleton className="h-64 w-full" />
          </div>
        </main>
        <PortalFooter />
      </div>
    )
  }

  // If validation completed without a session, fall back to login. We pass
  // the lifted `login` + `error` so the login form drives the shared session.
  if (!session || session.type !== 'tenant' || session.tenant.slug !== slug) {
    return <TenantLogin slug={slug} login={login} error={error} />
  }

  const tenantName = session.tenant.name

  async function handleLogout() {
    await logout()
    toast.success('Signed out')
    onLoggedOut()
  }

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="container mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white flex size-9 items-center justify-center rounded-lg shadow-sm dark:bg-emerald-500 dark:text-emerald-950">
              <Wifi className="size-5" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-foreground text-base font-semibold leading-tight sm:text-lg">
                {tenantName}
              </h1>
              <p className="text-muted-foreground text-xs">
                Operator Portal · {session.user?.role ?? 'operator'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-muted-foreground hidden text-xs sm:block">
              {session.user?.email}
            </div>
            <a
              href="/"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs transition-colors"
              title="Back to admin dashboard"
            >
              ← Admin
            </a>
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

      <main className="container mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="bg-muted/60 flex h-auto w-full flex-wrap justify-start gap-1 rounded-lg p-1.5 sm:flex-nowrap">
            <TabsTrigger value="overview" className="gap-1.5">
              <BarChart3 className="size-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="plans" className="gap-1.5">
              <Layers className="size-4" />
              Plans
            </TabsTrigger>
            <TabsTrigger value="vouchers" className="gap-1.5">
              <Ticket className="size-4" />
              Vouchers
            </TabsTrigger>
            <TabsTrigger value="orders" className="gap-1.5">
              <Receipt className="size-4" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="payments" className="gap-1.5">
              <CreditCard className="size-4" />
              Payments
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-1.5">
              <BarChart2 className="size-4" />
              Reports
            </TabsTrigger>
            <TabsTrigger value="nas" className="gap-1.5">
              <Network className="size-4" />
              NAS
            </TabsTrigger>
            <TabsTrigger value="agents" className="gap-1.5">
              <Users className="size-4" />
              Agents
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            <OverviewTab tenant={slug} />
          </TabsContent>
          <TabsContent value="plans" className="mt-6">
            <PlansTab tenant={slug} />
          </TabsContent>
          <TabsContent value="vouchers" className="mt-6">
            <VouchersTab tenant={slug} />
          </TabsContent>
          <TabsContent value="orders" className="mt-6">
            <OrdersTab tenant={slug} />
          </TabsContent>
          <TabsContent value="payments" className="mt-6">
            <PaymentsTab tenant={slug} />
          </TabsContent>
          <TabsContent value="reports" className="mt-6">
            <ReportsTab tenant={slug} />
          </TabsContent>
          <TabsContent value="nas" className="mt-6">
            <NasManagement tenant={slug} />
          </TabsContent>
          <TabsContent value="agents" className="mt-6">
            <AgentsTab tenant={slug} />
          </TabsContent>
        </Tabs>
      </main>

      <PortalFooter tenantName={tenantName} />
    </div>
  )
}

// When the stored session is no longer valid, the TenantLogin component is
// rendered directly above. This file is intentionally self-contained: no
// circular imports, no lazy loading needed.

function PortalSkeletonHeader() {
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
      <div className="container mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
    </header>
  )
}

function PortalFooter({ tenantName }: { tenantName?: string }) {
  return (
    <footer className="mt-auto border-t bg-background">
      <div className="container mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="text-muted-foreground">
          {tenantName ? `${tenantName} · ` : ''}Operator Portal
        </span>
        <span className="text-muted-foreground">
          Hotspot Billing System · Per-tenant SQLite isolation
        </span>
      </div>
    </footer>
  )
}
