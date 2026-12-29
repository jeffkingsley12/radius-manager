'use client'

import * as React from 'react'
import { Loader2, Package, Pencil, Plus, Trash2 } from 'lucide-react'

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
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toast } from 'sonner'

import { EmptyState, ErrorAlert } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import {
  formatCurrency,
  humanizeBytes,
  humanizeSeconds,
  type CurrencyConfig,
  type Plan,
} from './format'

interface PlansTabProps {
  tenant: string
}

export function PlansTab({ tenant }: PlansTabProps) {
  const { currency } = useCurrency()
  const url = `/api/plans?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<{ plans: Plan[] }>(url, [
    tenant,
  ])
  const plans = data?.plans ?? []

  const [editing, setEditing] = React.useState<Plan | null>(null)
  const [deleting, setDeleting] = React.useState<Plan | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Package className="size-4 text-emerald-600 dark:text-emerald-400" />
            Plans
          </span>
          <CreatePlanDialog tenant={tenant} currency={currency} onCreated={refetch} />
        </CardTitle>
        <CardDescription>
          Plans define price + RADIUS session limits. Active plans are
          purchasable; toggling re-provisions the group so existing vouchers
          inherit updates.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {error ? (
          <div className="px-6">
            <ErrorAlert message={error} />
          </div>
        ) : loading ? (
          <div className="space-y-2 px-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No plans yet"
            description="Create your first plan to start selling vouchers."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Name</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Validity</TableHead>
                  <TableHead className="text-center">Devices</TableHead>
                  <TableHead className="text-center">Orders</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    tenant={tenant}
                    currency={currency}
                    onUpdated={refetch}
                    onEdit={() => setEditing(plan)}
                    onDelete={() => setDeleting(plan)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <EditPlanDialog
        tenant={tenant}
        plan={editing}
        currency={currency}
        onOpenChange={(v) => {
          if (!v) setEditing(null)
        }}
        onSaved={refetch}
      />

      <DeletePlanDialog
        tenant={tenant}
        plan={deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null)
        }}
        onDeleted={refetch}
      />
    </Card>
  )
}

function PlanRow({
  plan,
  tenant,
  currency,
  onUpdated,
  onEdit,
  onDelete,
}: {
  plan: Plan
  tenant: string
  currency: CurrencyConfig
  onUpdated: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [toggling, setToggling] = React.useState(false)

  async function toggle(next: boolean) {
    setToggling(true)
    try {
      const res = await fetch(
        `/api/plans/${plan.id}?tenant=${encodeURIComponent(tenant)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ active: next }),
        },
      )
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(json.error || `Failed (${res.status})`)
      toast.success(`Plan "${plan.name}" ${next ? 'activated' : 'deactivated'}`)
      onUpdated()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not update plan', { description: msg })
    } finally {
      setToggling(false)
    }
  }

  return (
    <TableRow>
      <TableCell className="pl-6">
        <div className="flex flex-col">
          <span className="font-medium">{plan.name}</span>
          <span className="text-muted-foreground font-mono text-xs">
            {plan.radiusGroup}
          </span>
        </div>
      </TableCell>
      <TableCell className="tabular-nums">
        {formatCurrency(plan.priceUgx, currency)}
      </TableCell>
      <TableCell>{humanizeSeconds(plan.sessionTimeoutSeconds)}</TableCell>
      <TableCell>{humanizeBytes(plan.dataLimitBytes)}</TableCell>
      <TableCell>{humanizeSeconds(plan.validitySeconds)}</TableCell>
      <TableCell className="text-center tabular-nums">
        {plan.simultaneousUse === null || plan.simultaneousUse === 0 ? (
          <span className="text-muted-foreground">∞</span>
        ) : (
          plan.simultaneousUse
        )}
      </TableCell>
      <TableCell className="text-center tabular-nums">
        {plan.orderCount ?? 0}
      </TableCell>
      <TableCell>
        {plan.active ? (
          <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
            Active
          </Badge>
        ) : (
          <Badge variant="secondary">Inactive</Badge>
        )}
      </TableCell>
      <TableCell className="pr-6">
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 h-8 w-8 p-0"
            onClick={onEdit}
            aria-label={`Edit ${plan.name}`}
            title="Edit plan"
          >
            <Pencil className="size-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0"
            onClick={onDelete}
            aria-label={`Delete ${plan.name}`}
            title="Delete plan"
          >
            <Trash2 className="size-3.5" />
          </Button>
          <Switch
            checked={plan.active}
            disabled={toggling}
            onCheckedChange={toggle}
            aria-label={`Toggle ${plan.name}`}
          />
        </div>
      </TableCell>
    </TableRow>
  )
}

// ─── Create Plan dialog ──────────────────────────────────────────────────────

function CreatePlanDialog({
  tenant,
  currency,
  onCreated,
}: {
  tenant: string
  currency: CurrencyConfig
  onCreated: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState('')
  const [priceUgx, setPriceUgx] = React.useState('1000')
  const [sessionHours, setSessionHours] = React.useState('1')
  const [dataGb, setDataGb] = React.useState('1')
  const [validityHours, setValidityHours] = React.useState('24')
  const [simultaneousUse, setSimultaneousUse] = React.useState('1')
  const [active, setActive] = React.useState(true)
  const [submitting, setSubmitting] = React.useState(false)

  function reset() {
    setName('')
    setPriceUgx('1000')
    setSessionHours('1')
    setDataGb('1')
    setValidityHours('24')
    setSimultaneousUse('1')
    setActive(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Plan name is required.')
      return
    }
    const price = Number(priceUgx)
    const sHours = Number(sessionHours)
    const gb = Number(dataGb)
    const vHours = Number(validityHours)
    if (!Number.isFinite(price) || price <= 0) {
      toast.error('Price must be a positive integer (UGX).')
      return
    }
    if (!Number.isFinite(sHours) || sHours <= 0) {
      toast.error('Session timeout must be > 0 hours.')
      return
    }
    if (!Number.isFinite(gb) || gb < 0) {
      toast.error('Data limit (GB) must be ≥ 0.')
      return
    }
    if (!Number.isFinite(vHours) || vHours <= 0) {
      toast.error('Validity must be > 0 hours.')
      return
    }
    const simUse = Number(simultaneousUse)
    if (!Number.isFinite(simUse) || simUse < 0) {
      toast.error('Max concurrent sessions must be ≥ 0 (0 = unlimited).')
      return
    }
    setSubmitting(true)
    try {
      const body = {
        tenant,
        name: name.trim(),
        priceUgx: Math.round(price),
        sessionTimeoutSeconds: Math.round(sHours * 3600),
        dataLimitBytes: String(Math.round(gb * 1024 * 1024 * 1024)),
        validitySeconds: Math.round(vHours * 3600),
        simultaneousUse: simUse === 0 ? null : simUse,
        active,
      }
      const res = await fetch('/api/plans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        plan?: Plan
        error?: string
        details?: { formErrors?: string[]; fieldErrors?: Record<string, { _errors?: string[] }> }
      }
      if (!res.ok || !json.plan) {
        const fe = json.details?.fieldErrors
        const msgs = fe
          ? Object.entries(fe)
              .map(([k, v]) => `${k}: ${(v?._errors ?? []).join(', ')}`)
              .join(' · ')
          : undefined
        throw new Error(msgs || json.error || `Failed (${res.status})`)
      }
      toast.success('Plan created', {
        description: `${json.plan.name} · ${formatCurrency(json.plan.priceUgx, currency)}`,
      })
      onCreated()
      reset()
      setOpen(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not create plan', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
        >
          <Plus className="size-4" />
          New Plan
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create plan</DialogTitle>
          <DialogDescription>
            New plans get a matching RADIUS group with Session-Timeout and
            Mikrotik-Total-Limit reply attributes.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="plan-name">Name</Label>
            <Input
              id="plan-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 1 Hour, Daily, Weekly"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="plan-price">Price (UGX)</Label>
              <Input
                id="plan-price"
                type="number"
                min={1}
                value={priceUgx}
                onChange={(e) => setPriceUgx(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="plan-data">Data limit (GB)</Label>
              <Input
                id="plan-data"
                type="number"
                min={0}
                step="any"
                value={dataGb}
                onChange={(e) => setDataGb(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="plan-session">Session timeout (hours)</Label>
              <Input
                id="plan-session"
                type="number"
                min={0.0167}
                step="any"
                value={sessionHours}
                onChange={(e) => setSessionHours(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="plan-validity">Validity (hours)</Label>
              <Input
                id="plan-validity"
                type="number"
                min={0.0167}
                step="any"
                value={validityHours}
                onChange={(e) => setValidityHours(e.target.value)}
                inputMode="decimal"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="plan-simultaneous">Max concurrent sessions</Label>
            <Input
              id="plan-simultaneous"
              type="number"
              min={0}
              step={1}
              value={simultaneousUse}
              onChange={(e) => setSimultaneousUse(e.target.value)}
              inputMode="numeric"
            />
            <span className="text-muted-foreground text-xs">
              FreeRADIUS <code className="font-mono">Simultaneous-Use</code>.
              Default 1 — prevents voucher sharing. Set to 0 for unlimited.
              Requires <code className="font-mono">rlm_checkrad</code> in
              post-auth to enforce.
            </span>
          </div>
          <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
            <div className="flex flex-col">
              <Label htmlFor="plan-active">Active</Label>
              <span className="text-muted-foreground text-xs">
                Inactive plans are hidden from purchase.
              </span>
            </div>
            <Switch
              id="plan-active"
              checked={active}
              onCheckedChange={setActive}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating…
                </>
              ) : (
                'Create Plan'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Edit Plan dialog ────────────────────────────────────────────────────────

function EditPlanDialog({
  tenant,
  plan,
  currency,
  onOpenChange,
  onSaved,
}: {
  tenant: string
  plan: Plan | null
  currency: CurrencyConfig
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  // Pre-fill form whenever the target plan changes.
  const [name, setName] = React.useState('')
  const [priceUgx, setPriceUgx] = React.useState('')
  const [sessionHours, setSessionHours] = React.useState('')
  const [dataGb, setDataGb] = React.useState('')
  const [validityHours, setValidityHours] = React.useState('')
  const [simultaneousUse, setSimultaneousUse] = React.useState('1')
  const [active, setActive] = React.useState(true)
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (!plan) return
    setName(plan.name)
    setPriceUgx(String(plan.priceUgx))
    setSessionHours(String(+(plan.sessionTimeoutSeconds / 3600).toFixed(4)))
    const bytes = Number(plan.dataLimitBytes)
    setDataGb(+(bytes / 1024 / 1024 / 1024).toFixed(3).replace(/\.?0+$/, '').toString())
    setValidityHours(String(+(plan.validitySeconds / 3600).toFixed(4)))
    setSimultaneousUse(String(plan.simultaneousUse ?? 1))
    setActive(plan.active)
  }, [plan])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!plan) return
    if (!name.trim()) {
      toast.error('Plan name is required.')
      return
    }
    const price = Number(priceUgx)
    const sHours = Number(sessionHours)
    const gb = Number(dataGb)
    const vHours = Number(validityHours)
    if (!Number.isFinite(price) || price <= 0) {
      toast.error('Price must be a positive integer.')
      return
    }
    if (!Number.isFinite(sHours) || sHours <= 0) {
      toast.error('Session timeout must be > 0 hours.')
      return
    }
    if (!Number.isFinite(gb) || gb < 0) {
      toast.error('Data limit (GB) must be ≥ 0.')
      return
    }
    if (!Number.isFinite(vHours) || vHours <= 0) {
      toast.error('Validity must be > 0 hours.')
      return
    }
    const simUse = Number(simultaneousUse)
    if (!Number.isFinite(simUse) || simUse < 0) {
      toast.error('Max concurrent sessions must be ≥ 0 (0 = unlimited).')
      return
    }

    const body = {
      name: name.trim(),
      priceUgx: Math.round(price),
      sessionTimeoutSeconds: Math.round(sHours * 3600),
      dataLimitBytes: String(Math.round(gb * 1024 * 1024 * 1024)),
      validitySeconds: Math.round(vHours * 3600),
      simultaneousUse: simUse === 0 ? null : simUse,
      active,
    }
    setSubmitting(true)
    try {
      const res = await fetch(
        `/api/plans/${plan.id}?tenant=${encodeURIComponent(tenant)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const json = (await res.json().catch(() => ({}))) as {
        plan?: Plan
        error?: string
      }
      if (!res.ok || !json.plan) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Plan updated', {
        description: `${json.plan.name} · ${formatCurrency(json.plan.priceUgx, currency)}`,
      })
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not update plan', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={!!plan} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit plan</DialogTitle>
          <DialogDescription>
            Pre-filled with the plan&apos;s current values. Changes to
            session/data/validity limits automatically re-provision the
            matching RADIUS group so existing vouchers pick up the new limits.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-plan-name">Name</Label>
            <Input
              id="edit-plan-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 1 Hour, Daily, Weekly"
              autoFocus
            />
            {plan ? (
              <span className="text-muted-foreground font-mono text-xs">
                RADIUS group: {plan.radiusGroup}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-plan-price">Price (UGX)</Label>
              <Input
                id="edit-plan-price"
                type="number"
                min={1}
                value={priceUgx}
                onChange={(e) => setPriceUgx(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-plan-data">Data limit (GB)</Label>
              <Input
                id="edit-plan-data"
                type="number"
                min={0}
                step="any"
                value={dataGb}
                onChange={(e) => setDataGb(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-plan-session">Session timeout (hours)</Label>
              <Input
                id="edit-plan-session"
                type="number"
                min={0.0167}
                step="any"
                value={sessionHours}
                onChange={(e) => setSessionHours(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-plan-validity">Validity (hours)</Label>
              <Input
                id="edit-plan-validity"
                type="number"
                min={0.0167}
                step="any"
                value={validityHours}
                onChange={(e) => setValidityHours(e.target.value)}
                inputMode="decimal"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-plan-simultaneous">Max concurrent sessions</Label>
            <Input
              id="edit-plan-simultaneous"
              type="number"
              min={0}
              step={1}
              value={simultaneousUse}
              onChange={(e) => setSimultaneousUse(e.target.value)}
              inputMode="numeric"
            />
            <span className="text-muted-foreground text-xs">
              FreeRADIUS <code className="font-mono">Simultaneous-Use</code>.
              Default 1 — prevents voucher sharing. Set to 0 for unlimited.
              Requires <code className="font-mono">rlm_checkrad</code> in
              post-auth to enforce.
            </span>
          </div>
          <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
            <div className="flex flex-col">
              <Label htmlFor="edit-plan-active">Active</Label>
              <span className="text-muted-foreground text-xs">
                Inactive plans are hidden from purchase.
              </span>
            </div>
            <Switch
              id="edit-plan-active"
              checked={active}
              onCheckedChange={setActive}
            />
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
              className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving…
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Delete Plan dialog ──────────────────────────────────────────────────────

function DeletePlanDialog({
  tenant,
  plan,
  onOpenChange,
  onDeleted,
}: {
  tenant: string
  plan: Plan | null
  onOpenChange: (v: boolean) => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = React.useState(false)

  async function handleDelete() {
    if (!plan) return
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/plans/${plan.id}?tenant=${encodeURIComponent(tenant)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Plan deleted', {
        description: `"${plan.name}" and its RADIUS group were removed.`,
      })
      onDeleted()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not delete plan', { description: msg })
    } finally {
      setDeleting(false)
    }
  }

  const orderCount = plan?.orderCount ?? 0

  return (
    <AlertDialog open={!!plan} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete plan?</AlertDialogTitle>
          <AlertDialogDescription>
            Delete plan{' '}
            <span className="text-foreground font-medium">{plan?.name}</span>?
            This cannot be undone.
            {orderCount > 0 ? (
              <span className="mt-2 block text-amber-700 dark:text-amber-300">
                This plan has {orderCount} order
                {orderCount === 1 ? '' : 's'}. Plans with orders can&apos;t be
                deleted — disable it instead to preserve sales history.
              </span>
            ) : (
              <span className="mt-2 block">
                No orders reference this plan, so the matching RADIUS group
                will also be removed.
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={deleting}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            {deleting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting…
              </>
            ) : (
              'Delete Plan'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
