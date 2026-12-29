'use client'

import * as React from 'react'
import { Coins, Plus, Minus, Loader2, Zap } from 'lucide-react'
import { toast } from 'sonner'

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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

import { EmptyState, ErrorAlert } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import { humanizeSeconds, formatDateTime } from './format'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Credit {
  id: string
  username: string
  creditSeconds: number
  totalGrantedSeconds: number
  totalUsedSeconds: number
  lastGrantedAt: string | null
  lastUsedAt: string | null
  createdAt: string
  phone: string | null
  planName: string | null
}

interface CreditsResp {
  tenant: { slug: string; name: string }
  credits: Credit[]
  summary: {
    totalCredits: number
    totalCreditSeconds: number
    totalGrantedSeconds: number
    totalUsedSeconds: number
  }
}

// ─── Component ───────────────────────────────────────────────────────────────

interface PrepaidCreditsCardProps {
  tenant: string
}

export function PrepaidCreditsCard({ tenant }: PrepaidCreditsCardProps) {
  const url = `/api/credits?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<CreditsResp>(url, [tenant])

  const [adjusting, setAdjusting] = React.useState<Credit | null>(null)

  const credits = data?.credits ?? []
  const summary = data?.summary

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Coins className="size-4 text-amber-600 dark:text-amber-400" />
          Prepaid Credits
        </CardTitle>
        <CardDescription>
          The &ldquo;credit amount&rdquo; data store. Each voucher has a prepaid
          time balance that FreeRADIUS deducts from at auth time (via a stored
          procedure) and refunds on Accounting-Stop.{' '}
          <span className="text-muted-foreground">
            This is the atomic prepaid billing layer — no race conditions on
            simultaneous login.
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Summary */}
        {summary ? (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat
              label="Vouchers with credit"
              value={String(summary.totalCredits)}
            />
            <SummaryStat
              label="Remaining balance"
              value={humanizeSeconds(summary.totalCreditSeconds)}
            />
            <SummaryStat
              label="Total granted"
              value={humanizeSeconds(summary.totalGrantedSeconds)}
            />
            <SummaryStat
              label="Total used"
              value={humanizeSeconds(summary.totalUsedSeconds)}
            />
          </div>
        ) : null}

        {error ? (
          <ErrorAlert message={error} />
        ) : loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : credits.length === 0 ? (
          <EmptyState
            icon={Coins}
            title="No prepaid credits yet"
            description="Credits are created automatically when vouchers are minted. Each voucher starts with the plan's session timeout as its credit balance."
          />
        ) : (
          <div className="max-h-[50vh] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card z-10">
                <TableRow>
                  <TableHead className="pl-6">Voucher</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Used</TableHead>
                  <TableHead>Last activity</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {credits.map((c) => {
                  const isDepleted = c.creditSeconds <= 0
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="pl-6">
                        <div className="flex flex-col">
                          <code className="font-mono text-sm font-medium">
                            {c.username.slice(0, 4)}-{c.username.slice(4, 8)}
                          </code>
                          {c.phone ? (
                            <span className="text-muted-foreground text-xs">
                              {c.phone}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {c.planName ? (
                          <span className="text-sm">{c.planName}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          className={
                            isDepleted
                              ? 'border-transparent bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15'
                              : c.creditSeconds < 300
                                ? 'border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15'
                                : 'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                          }
                        >
                          {isDepleted ? 'depleted' : humanizeSeconds(c.creditSeconds)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-right text-sm tabular-nums">
                        {humanizeSeconds(c.totalUsedSeconds)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {c.lastUsedAt ? (
                          <span>{formatDateTime(c.lastUsedAt)}</span>
                        ) : c.lastGrantedAt ? (
                          <span className="text-muted-foreground">
                            granted {formatDateTime(c.lastGrantedAt)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">never used</span>
                        )}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 h-8 w-8 p-0"
                                onClick={() => setAdjusting(c)}
                                aria-label="Top up credit"
                              >
                                <Plus className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Top up / adjust credit</TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <AdjustCreditDialog
        tenant={tenant}
        credit={adjusting}
        onOpenChange={(v) => {
          if (!v) setAdjusting(null)
        }}
        onSaved={refetch}
      />
    </Card>
  )
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/40 rounded-lg p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-foreground mt-0.5 text-sm font-semibold tabular-nums">
        {value}
      </p>
    </div>
  )
}

// ─── Adjust dialog ───────────────────────────────────────────────────────────

function AdjustCreditDialog({
  tenant,
  credit,
  onOpenChange,
  onSaved,
}: {
  tenant: string
  credit: Credit | null
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  const [amount, setAmount] = React.useState('3600')
  const [mode, setMode] = React.useState<'topup' | 'deduct'>('topup')
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (credit) {
      setAmount('3600')
      setMode('topup')
    }
  }, [credit])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!credit) return
    const seconds = Number(amount)
    if (!Number.isFinite(seconds) || seconds <= 0) {
      toast.error('Amount must be a positive number of seconds.')
      return
    }
    const adjustment = mode === 'topup' ? seconds : -seconds
    setSubmitting(true)
    try {
      const res = await fetch(
        `/api/credits/${encodeURIComponent(credit.username)}?tenant=${encodeURIComponent(tenant)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ adjustmentSeconds: adjustment }),
        },
      )
      const json = (await res.json().catch(() => ({}))) as {
        credit?: { creditSeconds: number }
        error?: string
      }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success(mode === 'topup' ? 'Credit topped up' : 'Credit deducted', {
        description: `${humanizeSeconds(seconds)} ${mode === 'topup' ? 'added to' : 'deducted from'} ${credit.username.slice(0, 4)}-${credit.username.slice(4, 8)}. New balance: ${humanizeSeconds(json.credit?.creditSeconds ?? 0)}.`,
      })
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not adjust credit', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  if (!credit) return null

  return (
    <Dialog open={!!credit} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Coins className="size-4 text-amber-600 dark:text-amber-400" />
            Adjust prepaid credit
          </DialogTitle>
          <DialogDescription>
            Voucher{' '}
            <code className="font-mono">
              {credit.username.slice(0, 4)}-{credit.username.slice(4, 8)}
            </code>{' '}
            · current balance:{' '}
            <strong>{humanizeSeconds(credit.creditSeconds)}</strong>
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex gap-2">
            <Button
              type="button"
              variant={mode === 'topup' ? 'default' : 'outline'}
              onClick={() => setMode('topup')}
              className={mode === 'topup' ? 'flex-1 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950' : 'flex-1 gap-1.5'}
            >
              <Plus className="size-4" />
              Top up
            </Button>
            <Button
              type="button"
              variant={mode === 'deduct' ? 'default' : 'outline'}
              onClick={() => setMode('deduct')}
              className={mode === 'deduct' ? 'flex-1 gap-1.5 bg-rose-600 text-white hover:bg-rose-600/90' : 'flex-1 gap-1.5'}
            >
              <Minus className="size-4" />
              Deduct
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="credit-amount">Seconds</Label>
            <Input
              id="credit-amount"
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
            <div className="flex gap-1.5">
              {[600, 1800, 3600, 86400].map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => setAmount(String(s))}
                >
                  {humanizeSeconds(s)}
                </Button>
              ))}
            </div>
            <span className="text-muted-foreground text-xs">
              {mode === 'topup'
                ? 'Adds to the balance. Use for manual top-ups or refunds.'
                : 'Removes from the balance. Use for manual corrections or simulating auth-time deduction.'}
            </span>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className={
                mode === 'topup'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950'
                  : 'bg-rose-600 text-white hover:bg-rose-600/90'
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving…
                </>
              ) : mode === 'topup' ? (
                <>
                  <Plus className="size-4" />
                  Top up
                </>
              ) : (
                <>
                  <Minus className="size-4" />
                  Deduct
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
