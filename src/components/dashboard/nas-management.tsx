'use client'

import * as React from 'react'
import { Loader2, Network, Pencil, Plus, Server, ShieldCheck, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Switch } from '@/components/ui/switch'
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
import { formatDateTime } from './format'

// ─── NAS types ───────────────────────────────────────────────────────────────
// FreeRADIUS's nastype field enables vendor-specific attribute handling.
// "other" is the safe default; "mikrotik" is the most common for hotspot setups.

const NAS_TYPES = [
  { value: 'other', label: 'Other / Generic' },
  { value: 'mikrotik', label: 'MikroTik RouterOS' },
  { value: 'cisco', label: 'Cisco' },
  { value: 'juniper', label: 'Juniper' },
  { value: 'huawei', label: 'Huawei' },
  { value: 'ubiquiti', label: 'Ubiquiti' },
  { value: 'aruba', label: 'Aruba' },
]

// ─── Types (mirror the /api/nas response) ────────────────────────────────────

interface NasIp {
  id: string
  ip: string
  label: string | null
  createdAt: string
  frConfigured: boolean
  frType: string | null
  frRequireMessageAuthenticator: boolean | null
  frSrcIpaddr: string | null
  frVirtualServer: string | null
  hasSecret: boolean
}

interface NasResp {
  tenant: { slug: string; name: string }
  nasIps: NasIp[]
  nasTypes: string[]
}

// ─── Component ───────────────────────────────────────────────────────────────

interface NasManagementProps {
  tenant: string
}

export function NasManagement({ tenant }: NasManagementProps) {
  const url = `/api/nas?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<NasResp>(url, [tenant])

  const [adding, setAdding] = React.useState(false)
  const [deleting, setDeleting] = React.useState<NasIp | null>(null)
  const [editing, setEditing] = React.useState<NasIp | null>(null)

  const nasIps = data?.nasIps ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Network className="size-4 text-emerald-600 dark:text-emerald-400" />
            NAS Devices
          </span>
          <Button
            size="sm"
            onClick={() => setAdding(true)}
            className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
          >
            <Plus className="size-4" />
            Add NAS
          </Button>
        </CardTitle>
        <CardDescription>
          NAS (Network Access Server) devices that send Access-Requests to
          FreeRADIUS. Each registered IP is matched to a tenant and provisioned
          as a FreeRADIUS <code className="font-mono">nas</code> row with a
          shared secret. <strong>Require Message-Authenticator</strong> is ON by
          default — it mitigates the Blast-RADIUS vulnerability
          (CVE-2024-3596).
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
        ) : nasIps.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No NAS devices registered"
            description="Register the IP of a router / access point so the system can authenticate vouchers coming from it."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">IP address</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>FR config</TableHead>
                  <TableHead>Msg-Auth</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {nasIps.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="pl-6">
                      <code className="font-mono text-sm font-medium">
                        {n.ip}
                      </code>
                    </TableCell>
                    <TableCell>
                      {n.label ? (
                        <span className="text-sm">{n.label}</span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {n.frType ? (
                        <Badge variant="secondary" className="font-mono text-xs">
                          {n.frType}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {n.frConfigured ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
                              <Server className="size-3" />
                              configured
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            <div className="flex flex-col gap-0.5 text-xs">
                              <span>Secret: set</span>
                              {n.frSrcIpaddr ? <span>Source IP: {n.frSrcIpaddr}</span> : null}
                              {n.frVirtualServer ? <span>Virtual server: {n.frVirtualServer}</span> : null}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <Badge variant="secondary">no FR row</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {n.frConfigured ? (
                        n.frRequireMessageAuthenticator ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
                                <ShieldCheck className="size-3" />
                                required
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs">
                              Message-Authenticator is required in all requests
                              from this device. This is the secure default
                              (Blast-RADIUS mitigation).
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge className="border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15">
                                <ShieldAlert className="size-3" />
                                off
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs">
                              <strong>Security risk:</strong> Message-Authenticator
                              is not required. This device is vulnerable to
                              Blast-RADIUS (CVE-2024-3596) attacks. Enable it in
                              the edit dialog unless the NAS doesn&apos;t support it.
                            </TooltipContent>
                          </Tooltip>
                        )
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatDateTime(n.createdAt)}
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 h-8 w-8 p-0"
                          onClick={() => setEditing(n)}
                          aria-label={`Edit NAS ${n.ip}`}
                          title="Edit NAS"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0"
                          onClick={() => setDeleting(n)}
                          aria-label={`Delete NAS ${n.ip}`}
                          title="Delete NAS"
                        >
                          <Trash2 className="size-3.5" />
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

      <AddNasDialog
        tenant={tenant}
        open={adding}
        onOpenChange={setAdding}
        onAdded={refetch}
      />

      <EditNasDialog
        tenant={tenant}
        nas={editing}
        onOpenChange={(v) => {
          if (!v) setEditing(null)
        }}
        onSaved={refetch}
      />

      <DeleteNasDialog
        tenant={tenant}
        nas={deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null)
        }}
        onDeleted={refetch}
      />
    </Card>
  )
}

// ─── Shared form fields ──────────────────────────────────────────────────────

function NasTypeSelect({
  value,
  onChange,
  id,
}: {
  value: string
  onChange: (v: string) => void
  id?: string
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {NAS_TYPES.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function MessageAuthenticatorToggle({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="msg-auth" className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          Require Message-Authenticator
        </Label>
        <Switch
          id="msg-auth"
          checked={checked}
          onCheckedChange={onChange}
        />
      </div>
      {checked ? (
        <span className="text-muted-foreground text-xs">
          Message-Authenticator is required in all requests. This is the secure
          default — mitigates Blast-RADIUS (CVE-2024-3596).
        </span>
      ) : (
        <Alert variant="destructive" className="py-2">
          <ShieldAlert className="size-4" />
          <AlertTitle className="text-xs">Security risk</AlertTitle>
          <AlertDescription className="text-xs">
            Disabling Message-Authenticator makes this device vulnerable to
            Blast-RADIUS attacks. Only disable if the NAS firmware
            doesn&apos;t support it, and upgrade the firmware as soon as possible.
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}

// ─── Add NAS dialog ──────────────────────────────────────────────────────────

function AddNasDialog({
  tenant,
  open,
  onOpenChange,
  onAdded,
}: {
  tenant: string
  open: boolean
  onOpenChange: (v: boolean) => void
  onAdded: () => void
}) {
  const [ip, setIp] = React.useState('')
  const [label, setLabel] = React.useState('')
  const [frSecret, setFrSecret] = React.useState('')
  const [frType, setFrType] = React.useState('mikrotik')
  const [frRequireMsgAuth, setFrRequireMsgAuth] = React.useState(true)
  const [frSrcIpaddr, setFrSrcIpaddr] = React.useState('')
  const [frVirtualServer, setFrVirtualServer] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  function reset() {
    setIp('')
    setLabel('')
    setFrSecret('')
    setFrType('mikrotik')
    setFrRequireMsgAuth(true)
    setFrSrcIpaddr('')
    setFrVirtualServer('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedIp = ip.trim()
    if (!trimmedIp) {
      toast.error('IP address is required.')
      return
    }
    if (trimmedIp.length > 100) {
      toast.error('IP address is too long (max 100 chars).')
      return
    }
    if (frSecret && frSecret.length < 8) {
      toast.error('FreeRADIUS shared secret must be at least 8 characters.')
      return
    }
    setSubmitting(true)
    try {
      const body: Record<string, unknown> = {
        tenantSlug: tenant,
        ip: trimmedIp,
        label: label.trim() || undefined,
        frType,
        frRequireMessageAuthenticator: frRequireMsgAuth,
        frSrcIpaddr: frSrcIpaddr.trim() || undefined,
        frVirtualServer: frVirtualServer.trim() || undefined,
      }
      if (frSecret) body.frSecret = frSecret
      const res = await fetch('/api/nas', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('NAS registered', {
        description: frSecret
          ? `${trimmedIp} added · FreeRADIUS nas row created (${frType}, msg-auth ${frRequireMsgAuth ? 'on' : 'off'}).`
          : `${trimmedIp} added to the tenant registry.`,
      })
      onAdded()
      reset()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not register NAS', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v)
        if (!v) reset()
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Register NAS device</DialogTitle>
          <DialogDescription>
            Add a router / access point so its Access-Requests are attributed to
            this tenant. A FreeRADIUS <code className="font-mono">nas</code> row
            with a shared secret lets <code className="font-mono">radiusd</code>{' '}
            accept the device.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nas-ip">IP address *</Label>
            <Input
              id="nas-ip"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="10.0.0.1 or 192.168.88.1"
              autoFocus
              className="font-mono"
            />
            <span className="text-muted-foreground text-xs">
              IPv4 / IPv6 / hostname. Must be unique per tenant.
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nas-label">Label (optional)</Label>
            <Input
              id="nas-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Kampala AP · Floor 2"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nas-type">NAS type</Label>
            <NasTypeSelect id="nas-type" value={frType} onChange={setFrType} />
            <span className="text-muted-foreground text-xs">
              Enables vendor-specific attribute handling. Use MikroTik for
              RouterOS hotspot setups.
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nas-secret">FreeRADIUS shared secret *</Label>
            <Input
              id="nas-secret"
              type="password"
              value={frSecret}
              onChange={(e) => setFrSecret(e.target.value)}
              placeholder="Minimum 8 characters"
            />
            <span className="text-muted-foreground text-xs">
              Stored in the <code className="font-mono">nas</code> table. Never
              exposed again after saving — rotate via Edit if compromised.
            </span>
          </div>
          <MessageAuthenticatorToggle
            checked={frRequireMsgAuth}
            onChange={setFrRequireMsgAuth}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nas-srcip">Source IP (optional)</Label>
              <Input
                id="nas-srcip"
                value={frSrcIpaddr}
                onChange={(e) => setFrSrcIpaddr(e.target.value)}
                placeholder="For multi-homed servers"
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nas-vserver">Virtual server (optional)</Label>
              <Input
                id="nas-vserver"
                value={frVirtualServer}
                onChange={(e) => setFrVirtualServer(e.target.value)}
                placeholder="Per-tenant isolation"
                className="font-mono text-xs"
              />
            </div>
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
                'Register NAS'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Edit NAS dialog ─────────────────────────────────────────────────────────

function EditNasDialog({
  tenant,
  nas,
  onOpenChange,
  onSaved,
}: {
  tenant: string
  nas: NasIp | null
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  const [label, setLabel] = React.useState('')
  const [frSecret, setFrSecret] = React.useState('')
  const [frType, setFrType] = React.useState('other')
  const [frRequireMsgAuth, setFrRequireMsgAuth] = React.useState(true)
  const [frSrcIpaddr, setFrSrcIpaddr] = React.useState('')
  const [frVirtualServer, setFrVirtualServer] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (!nas) return
    setLabel(nas.label ?? '')
    setFrSecret('')
    setFrType(nas.frType ?? 'other')
    setFrRequireMsgAuth(nas.frRequireMessageAuthenticator ?? true)
    setFrSrcIpaddr(nas.frSrcIpaddr ?? '')
    setFrVirtualServer(nas.frVirtualServer ?? '')
  }, [nas])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!nas) return
    if (frSecret && frSecret.length < 8) {
      toast.error('FreeRADIUS shared secret must be at least 8 characters.')
      return
    }
    const body: Record<string, unknown> = {
      label: label.trim(),
      frType,
      frRequireMessageAuthenticator: frRequireMsgAuth,
      frSrcIpaddr: frSrcIpaddr.trim(),
      frVirtualServer: frVirtualServer.trim(),
    }
    if (frSecret) body.frSecret = frSecret
    setSubmitting(true)
    try {
      const res = await fetch(
        `/api/nas/${nas.id}?tenant=${encodeURIComponent(tenant)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('NAS updated', {
        description: `${nas.ip} saved · type=${frType} · msg-auth=${frRequireMsgAuth ? 'on' : 'off'}${frSecret ? ' · secret rotated' : ''}.`,
      })
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not update NAS', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={!!nas} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit NAS device</DialogTitle>
          <DialogDescription>
            Update the device&apos;s label, type, security settings, and/or
            rotate its shared secret. The IP address is the device&apos;s
            identity and can&apos;t be changed.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-nas-ip">IP address</Label>
            <Input
              id="edit-nas-ip"
              value={nas?.ip ?? ''}
              readOnly
              disabled
              className="text-muted-foreground font-mono"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-nas-label">Label (optional)</Label>
            <Input
              id="edit-nas-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Kampala AP · Floor 2"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-nas-type">NAS type</Label>
            <NasTypeSelect id="edit-nas-type" value={frType} onChange={setFrType} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-nas-secret">
              New shared secret (optional)
            </Label>
            <Input
              id="edit-nas-secret"
              type="password"
              value={frSecret}
              onChange={(e) => setFrSecret(e.target.value)}
              placeholder="Leave blank to keep current"
            />
            <span className="text-muted-foreground text-xs">
              If set, rotates the <code className="font-mono">nas</code> row
              secret. The secret is never exposed after saving.
            </span>
          </div>
          <MessageAuthenticatorToggle
            checked={frRequireMsgAuth}
            onChange={setFrRequireMsgAuth}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-nas-srcip">Source IP (optional)</Label>
              <Input
                id="edit-nas-srcip"
                value={frSrcIpaddr}
                onChange={(e) => setFrSrcIpaddr(e.target.value)}
                placeholder="Multi-homed servers"
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-nas-vserver">Virtual server (optional)</Label>
              <Input
                id="edit-nas-vserver"
                value={frVirtualServer}
                onChange={(e) => setFrVirtualServer(e.target.value)}
                placeholder="Per-tenant isolation"
                className="font-mono text-xs"
              />
            </div>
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

function DeleteNasDialog({
  tenant,
  nas,
  onOpenChange,
  onDeleted,
}: {
  tenant: string
  nas: NasIp | null
  onOpenChange: (v: boolean) => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = React.useState(false)

  async function handleDelete() {
    if (!nas) return
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/nas/${nas.id}?tenant=${encodeURIComponent(tenant)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('NAS removed', {
        description: `${nas.ip} removed · FreeRADIUS nas row also cleared.`,
      })
      onDeleted()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not delete NAS', { description: msg })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={!!nas} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove NAS device?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes{' '}
            <code className="font-mono text-foreground">{nas?.ip}</code>
            {nas?.label ? (
              <>
                {' '}
                (<span className="text-foreground">{nas.label}</span>)
              </>
            ) : null}{' '}
            from this tenant and deletes the FreeRADIUS{' '}
            <code className="font-mono">nas</code> row. Access-Requests from
            this device will be silently dropped. This cannot be undone.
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
              'Remove NAS'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
