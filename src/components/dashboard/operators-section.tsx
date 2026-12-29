'use client'

import * as React from 'react'
import {
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { EmptyState, ErrorAlert } from './shared'
import { useApi } from './use-api'
import { formatDateTime, type Tenant } from './format'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Operator {
  id: string
  email: string
  name: string | null
  role: string
  createdAt: string
  tenant: { id: string; slug: string; name: string }
}

interface OperatorsResp {
  operators: Operator[]
}

// ─── Main section ────────────────────────────────────────────────────────────

export function OperatorsSection() {
  const { data, loading, error, refetch } = useApi<OperatorsResp>(
    '/api/operators',
    [],
  )
  const operators = data?.operators ?? []

  const [editing, setEditing] = React.useState<Operator | null>(null)
  const [deleting, setDeleting] = React.useState<Operator | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <UserCog className="size-4 text-emerald-600 dark:text-emerald-400" />
            Operators
          </span>
          <CreateOperatorDialog onCreated={refetch} />
        </CardTitle>
        <CardDescription>
          Tenant staff who can log into each tenant&rsquo;s operator portal
          (<code className="font-mono">/?portal=&lt;slug&gt;</code>). Edit to
          change name, role, or reset password. Delete to revoke access.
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
        ) : operators.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No operators yet"
            description="Create an operator account so a tenant's staff can log into their portal."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Operator</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {operators.map((op) => (
                  <TableRow key={op.id}>
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {op.name ?? op.email}
                        </span>
                        <span className="text-muted-foreground flex items-center gap-1 text-xs">
                          <Mail className="size-3" />
                          {op.email}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">{op.tenant.name}</span>
                        <code className="text-muted-foreground font-mono text-xs">
                          {op.tenant.slug}
                        </code>
                      </div>
                    </TableCell>
                    <TableCell>
                      {op.role === 'admin' ? (
                        <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border-transparent">
                          <ShieldCheck className="size-3" />
                          admin
                        </Badge>
                      ) : (
                        <Badge variant="secondary">staff</Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-6">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 gap-1.5"
                          onClick={() => setEditing(op)}
                        >
                          <Pencil className="size-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 gap-1.5"
                          onClick={() => setDeleting(op)}
                        >
                          <Trash2 className="size-3.5" />
                          <span className="hidden sm:inline">Delete</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {editing ? (
        <EditOperatorDialog
          operator={editing}
          open={!!editing}
          onOpenChange={(v) => {
            if (!v) setEditing(null)
          }}
          onSaved={refetch}
        />
      ) : null}

      <DeleteOperatorDialog
        operator={deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null)
        }}
        onDeleted={refetch}
      />
    </Card>
  )
}

// ─── Create operator dialog ──────────────────────────────────────────────────

function CreateOperatorDialog({
  onCreated,
}: {
  onCreated: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const { data: tenantsData } = useApi<{ tenants: Tenant[] }>(
    '/api/tenants',
    [],
  )
  const tenants = tenantsData?.tenants ?? []

  const [tenantSlug, setTenantSlug] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [name, setName] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [role, setRole] = React.useState<'admin' | 'staff'>('staff')
  const [submitting, setSubmitting] = React.useState(false)

  function reset() {
    setTenantSlug('')
    setEmail('')
    setName('')
    setPassword('')
    setRole('staff')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!tenantSlug) {
      toast.error('Select a tenant.')
      return
    }
    if (!email.trim()) {
      toast.error('Email is required.')
      return
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/operators', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenantSlug,
          email: email.trim(),
          password,
          name: name.trim() || undefined,
          role,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        operator?: Operator
        error?: string
      }
      if (!res.ok || !json.operator) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Operator created', {
        description: `${json.operator.email} can now log into ${json.operator.tenant.name}'s portal.`,
      })
      onCreated()
      reset()
      setOpen(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not create operator', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
        >
          <Plus className="size-4" />
          New Operator
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create operator</DialogTitle>
          <DialogDescription>
            A new login for a tenant&rsquo;s operator portal. The operator will
            be able to manage that tenant&rsquo;s plans, vouchers, and payments.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="op-tenant">Tenant</Label>
            <Select value={tenantSlug} onValueChange={setTenantSlug}>
              <SelectTrigger id="op-tenant">
                <SelectValue placeholder="Select a tenant…" />
              </SelectTrigger>
              <SelectContent>
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.slug}>
                    {t.name} ({t.slug})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="op-email">Email</Label>
            <Input
              id="op-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ops@example.co.ug"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="op-name">Display name (optional)</Label>
            <Input
              id="op-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Operator"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="op-password">Password</Label>
            <Input
              id="op-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="op-role">Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as 'admin' | 'staff')}
            >
              <SelectTrigger id="op-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">admin — full access</SelectItem>
                <SelectItem value="staff">staff — limited access</SelectItem>
              </SelectContent>
            </Select>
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
                'Create Operator'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Edit operator dialog ────────────────────────────────────────────────────

function EditOperatorDialog({
  operator,
  open,
  onOpenChange,
  onSaved,
}: {
  operator: Operator
  open: boolean
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  const [email, setEmail] = React.useState(operator.email)
  const [name, setName] = React.useState(operator.name ?? '')
  const [role, setRole] = React.useState<'admin' | 'staff'>(
    operator.role === 'admin' ? 'admin' : 'staff',
  )
  const [password, setPassword] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  // Reset local state when the target operator changes
  React.useEffect(() => {
    setEmail(operator.email)
    setName(operator.name ?? '')
    setRole(operator.role === 'admin' ? 'admin' : 'staff')
    setPassword('')
  }, [operator])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const body: Record<string, string> = {
        email: email.trim(),
        name: name.trim(),
        role,
      }
      // Only send password if the admin typed a new one (password reset).
      if (password.length > 0) {
        if (password.length < 6) {
          toast.error('New password must be at least 6 characters.')
          setSubmitting(false)
          return
        }
        body.password = password
      }
      const res = await fetch(`/api/operators/${operator.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        operator?: Operator
        error?: string
      }
      if (!res.ok || !json.operator) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Operator updated', {
        description: password
          ? `${json.operator.email} updated — password reset.`
          : `${json.operator.email} updated.`,
      })
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not update operator', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserCog className="size-4 text-emerald-600 dark:text-emerald-400" />
            Edit operator
          </DialogTitle>
          <DialogDescription>
            Update profile or reset password for{' '}
            <span className="font-medium text-foreground">
              {operator.tenant.name}
            </span>
            . Active sessions are not affected — the operator&rsquo;s current
            token stays valid until it expires or they sign out.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ed-email">Email</Label>
            <Input
              id="ed-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ed-name">Display name</Label>
            <Input
              id="ed-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="(none)"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ed-role">Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as 'admin' | 'staff')}
            >
              <SelectTrigger id="ed-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">admin — full access</SelectItem>
                <SelectItem value="staff">staff — limited access</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ed-password" className="flex items-center gap-1.5">
              <KeyRound className="size-3.5" />
              Reset password
            </Label>
            <Input
              id="ed-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
            />
            <span className="text-muted-foreground text-xs">
              Only fill this in to set a new password.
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

// ─── Delete confirmation ─────────────────────────────────────────────────────

function DeleteOperatorDialog({
  operator,
  onOpenChange,
  onDeleted,
}: {
  operator: Operator | null
  onOpenChange: (v: boolean) => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = React.useState(false)

  async function handleDelete() {
    if (!operator) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/operators/${operator.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Operator deleted', {
        description: `${operator.email} can no longer log in to ${operator.tenant.name}.`,
      })
      onDeleted()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not delete operator', { description: msg })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={!!operator} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete operator?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes{' '}
            <span className="text-foreground font-medium">
              {operator?.email}
            </span>{' '}
            from{' '}
            <span className="text-foreground font-medium">
              {operator?.tenant.name}
            </span>
            . They will immediately lose access to the operator portal. This
            cannot be undone.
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
              'Delete Operator'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
