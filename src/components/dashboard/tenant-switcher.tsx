'use client'

import * as React from 'react'
import { Building2, Check, ChevronDown, Users } from 'lucide-react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { Tenant } from './format'

interface TenantSwitcherProps {
  tenants: Tenant[]
  value: string
  onChange: (slug: string) => void
  loading?: boolean
  disabled?: boolean
}

// Tenant switcher built on DropdownMenu (not Radix Select).
//
// Radix Select registers item selection via onPointerUp, which is fragile
// when the popper content is still animating into place (slide-in + translate
// offsets) — a real user's pointerup can land a few pixels off the pointerdown
// target, and Radix silently drops the selection. DropdownMenu uses onSelect
// (a click-based handler) which is robust to pointer movement. For a critical
// navigation element like the tenant switcher, reliability wins over the
// Select component's keyboard type-ahead (which we don't need for ~3-10
// tenants).
export function TenantSwitcher({
  tenants,
  value,
  onChange,
  loading = false,
  disabled = false,
}: TenantSwitcherProps) {
  const [open, setOpen] = React.useState(false)

  if (loading) {
    return <Skeleton className="h-9 w-56" />
  }

  const selected = tenants.find((t) => t.slug === value) ?? null

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label="Select tenant"
          aria-expanded={open}
          disabled={disabled || tenants.length === 0}
          className="h-9 w-full min-w-[14rem] justify-between gap-2 px-3 sm:w-64"
        >
          <span className="flex items-center gap-2 overflow-hidden">
            <Building2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {selected ? (
              <span className="truncate text-sm font-medium">
                {selected.name}
              </span>
            ) : (
              <span className="text-muted-foreground text-sm">
                Select tenant…
              </span>
            )}
          </span>
          <ChevronDown
            className={cn(
              'size-4 shrink-0 opacity-50 transition-transform',
              open && 'rotate-180',
            )}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-[14rem] sm:w-64"
        // Close on any interaction (default). onSelect fires before close.
      >
        {tenants.length === 0 ? (
          <div className="text-muted-foreground flex items-center gap-2 px-2 py-3 text-sm">
            <Users className="size-4" />
            No tenants yet
          </div>
        ) : (
          <>
            <DropdownMenuLabel className="text-muted-foreground text-xs uppercase tracking-wide">
              Tenants
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {tenants.map((t) => {
              const isActive = t.slug === value
              return (
                <DropdownMenuItem
                  key={t.id}
                  // onSelect is click-based — robust to pointer movement
                  // during the open animation. This is the key difference
                  // from Radix Select's onPointerUp.
                  onSelect={(e) => {
                    e.preventDefault() // keep menu pattern, but we close manually
                    onChange(t.slug)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex cursor-pointer items-start justify-between gap-3 py-2',
                    isActive && 'bg-accent',
                  )}
                >
                  <span className="flex flex-col items-start gap-0.5">
                    <span className="text-sm font-medium leading-tight">
                      {t.name}
                    </span>
                    <span className="text-muted-foreground text-xs leading-tight">
                      {t.slug}
                    </span>
                  </span>
                  {isActive ? (
                    <Check className="text-emerald-600 dark:text-emerald-400 mt-0.5 size-4 shrink-0" />
                  ) : null}
                </DropdownMenuItem>
              )
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
