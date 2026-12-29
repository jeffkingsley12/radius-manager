'use client'

import * as React from 'react'
import { type LucideIcon } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string
  icon: LucideIcon
  hint?: string
  accent?: 'emerald' | 'amber' | 'sky' | 'violet' | 'slate'
  loading?: boolean
  className?: string
}

const accentClasses: Record<NonNullable<StatCardProps['accent']>, string> = {
  emerald:
    'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20',
  sky: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-1 ring-teal-500/20',
  violet:
    'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 ring-1 ring-fuchsia-500/20',
  slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 ring-1 ring-slate-500/20',
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  accent = 'slate',
  loading = false,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('overflow-hidden py-0', className)}>
      <CardContent className="flex items-start gap-4 p-5">
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-lg',
            accentClasses[accent],
          )}
        >
          <Icon className="size-5" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-muted-foreground truncate text-xs font-medium uppercase tracking-wide">
            {label}
          </span>
          {loading ? (
            <Skeleton className="h-6 w-24" />
          ) : (
            <span className="text-foreground truncate text-2xl font-semibold tabular-nums">
              {value}
            </span>
          )}
          {hint ? (
            <span className="text-muted-foreground truncate text-xs">{hint}</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
