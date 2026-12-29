'use client'

import * as React from 'react'
import {
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  Ticket,
} from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { useApi } from './use-api'
import { formatCurrency, type Plan } from './format'

interface PlansResp { plans: Plan[] }

interface GeneratedVoucher {
  code: string
  password: string
  planName: string
}

interface ManualVoucherDialogProps {
  tenant: string
  open: boolean
  onOpenChange: (v: boolean) => void
  onGenerated: () => void
}

export function ManualVoucherDialog({ tenant, open, onOpenChange, onGenerated }: ManualVoucherDialogProps) {
  const plansUrl = `/api/plans?tenant=${encodeURIComponent(tenant)}`
  const { data: plansData } = useApi<PlansResp>(plansUrl, [tenant])
  const plans = plansData?.plans.filter((p) => p.active) ?? []

  const [selectedPlan, setSelectedPlan] = React.useState<string>('')
  const [customerPhone, setCustomerPhone] = React.useState('')
  const [count, setCount] = React.useState('1')
  const [generating, setGenerating] = React.useState(false)
  const [results, setResults] = React.useState<GeneratedVoucher[] | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!selectedPlan && plans.length > 0) {
      setSelectedPlan(plans[0].id)
    }
  }, [plans, selectedPlan])

  React.useEffect(() => {
    if (!open) {
      setResults(null)
      setCustomerPhone('')
      setCount('1')
      setCopied(false)
    }
  }, [open])

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlan) {
      toast.error('Select a plan first')
      return
    }
    const numCount = parseInt(count, 10)
    if (isNaN(numCount) || numCount < 1 || numCount > 100) {
      toast.error('Count must be between 1 and 100')
      return
    }
    setGenerating(true)
    setResults(null)
    try {
      // Get the operator session token from localStorage (same key as usePortalAuth)
      const token = typeof window !== 'undefined'
        ? window.localStorage.getItem('hotspot-billing:tenant-session')
        : null

      const res = await fetch('/api/vouchers/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          tenantSlug: tenant,
          planId: selectedPlan,
          customerPhone: customerPhone || undefined,
          count: numCount,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to generate vouchers')
        return
      }
      toast.success(data.message)
      setResults(data.vouchers)
      onGenerated()
    } catch {
      toast.error('Network error')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopyAll() {
    if (!results) return
    const text = results.map((v) => `${v.code} | ${v.password}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success(`${results.length} voucher(s) copied to clipboard`)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Copy failed')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ticket className="size-4 text-emerald-600 dark:text-emerald-400" />
            Generate Vouchers
          </DialogTitle>
          <DialogDescription>
            Manually generate voucher codes for customers. These are complimentary
            (no charge) — use for promotions, customer support, or walk-in sales.
          </DialogDescription>
        </DialogHeader>

        {results ? (
          <div className="space-y-3">
            <Alert className="border-emerald-500/30 bg-emerald-500/10">
              <CheckCircle2 className="size-4" />
              <AlertTitle>{results.length} voucher(s) generated!</AlertTitle>
              <AlertDescription>
                Each voucher is ready to use. Share the code + password with the customer.
              </AlertDescription>
            </Alert>

            <div className="max-h-60 overflow-y-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead className="pl-3">Code</TableHead>
                    <TableHead>Password</TableHead>
                    <TableHead className="pr-3">Plan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((v, i) => (
                    <TableRow key={i}>
                      <TableCell className="pl-3 font-mono text-xs font-bold">{v.code}</TableCell>
                      <TableCell className="font-mono text-xs">{v.password}</TableCell>
                      <TableCell className="pr-3 text-xs">{v.planName}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={handleCopyAll}>
                {copied ? <CheckCircle2 className="size-3" /> : <Copy className="size-3" />}
                {copied ? 'Copied!' : 'Copy all'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setResults(null)}
              >
                <Plus className="size-3" />
                Generate more
              </Button>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={handleGenerate}>
            {/* Plan selection */}
            <div className="space-y-1.5">
              <Label>Plan</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-40 overflow-y-auto">
                {plans.map((p) => {
                  const isSelected = selectedPlan === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPlan(p.id)}
                      className={`text-left rounded-lg border-2 p-2 transition-colors ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500/5'
                          : 'border-border hover:border-emerald-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">{p.name}</span>
                        <span className="text-sm font-bold">{formatCurrency(p.priceUgx)}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Count + customer phone */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="voucher-count">How many?</Label>
                <Input
                  id="voucher-count"
                  type="number"
                  min="1"
                  max="100"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customer-phone">Customer phone (optional)</Label>
                <Input
                  id="customer-phone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="2567xxxxxxxx"
                  className="font-mono"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={generating || !selectedPlan}
                className="bg-emerald-600 text-white hover:bg-emerald-600/90"
              >
                {generating ? <Loader2 className="size-4 animate-spin" /> : <Ticket className="size-4" />}
                Generate {count > 1 ? `${count} Vouchers` : 'Voucher'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
