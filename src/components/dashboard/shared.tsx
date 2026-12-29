'use client'

import * as React from 'react'
import { type LucideIcon, Inbox } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ─── Provider badges ─────────────────────────────────────────────────────────
// MTN = yellow, Airtel = red, both with proper contrast in dark mode.

export function ProviderBadge({
  provider,
}: {
  provider: string | null | undefined
}) {
  if (!provider) return <span className="text-muted-foreground">—</span>
  const normalized = provider.toLowerCase()
  if (normalized === 'mtn') {
    return (
      <Badge className="border-transparent bg-yellow-400 text-yellow-950 hover:bg-yellow-400">
        MTN
      </Badge>
    )
  }
  if (normalized === 'airtel') {
    return (
      <Badge className="border-transparent bg-red-600 text-white hover:bg-red-600">
        Airtel
      </Badge>
    )
  }
  return <Badge variant="secondary">{provider}</Badge>
}

// ─── Status badges ───────────────────────────────────────────────────────────

const statusMap: Record<
  string,
  { label: string; className: string }
> = {
  completed: {
    label: 'Completed',
    className:
      'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
  },
  pending: {
    label: 'Pending',
    className:
      'border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15',
  },
  failed: {
    label: 'Failed',
    className:
      'border-transparent bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-500/15',
  },
  refunded: {
    label: 'Refunded',
    className:
      'border-transparent bg-orange-500/15 text-orange-700 dark:text-orange-300 hover:bg-orange-500/15',
  },
  active: {
    label: 'Active',
    className:
      'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15',
  },
  suspended: {
    label: 'Suspended',
    className:
      'border-transparent bg-red-500/15 text-red-700 dark:text-red-300 hover:bg-red-500/15',
  },
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-muted-foreground">—</span>
  const cfg = statusMap[status.toLowerCase()] ?? {
    label: status,
    className: '',
  }
  return <Badge className={cn(cfg.className)}>{cfg.label}</Badge>
}

// ─── Empty state ─────────────────────────────────────────────────────────────

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full">
        <Icon className="size-5" />
      </div>
      <p className="text-foreground text-sm font-medium">{title}</p>
      {description ? (
        <p className="text-muted-foreground max-w-sm text-xs">{description}</p>
      ) : null}
    </div>
  )
}

// ─── Error alert ─────────────────────────────────────────────────────────────

export function ErrorAlert({
  message,
  className,
}: {
  message: string
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300',
        className,
      )}
    >
      <span className="font-medium">Error:</span> {message}
    </div>
  )
}
