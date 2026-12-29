'use client'

import * as React from 'react'
import { Loader2, Network, Plus, Server, Trash2 } from 'lucide-react'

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
import { toast } from 'sonner'

import { EmptyState, ErrorAlert, StatusBadge } from './shared'
import { useApi } from './use-api'
import { formatDateTime, type Tenant } from './format'

interface TenantsTabProps {
  // When a tenant is created, this fires with its slug so the parent can
  // auto-select it in the switcher.
  onTenantCreated?: (slug: string) => void
}

export function TenantsTab({ onTenantCreated }: TenantsTabProps) {
  const { data, loading, error, refetch } = useApi<{ tenants: Tenant[] }>(
    '/api/tenants',
    [],
  )
  const tenants = data?.tenants ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Server className="size-4 text-emerald-600 dark:text-emerald-400" />
            Tenants
          </span>
          <CreateTenantDialog
            onCreated={(slug) => {
              refetch()
              onTenantCreated?.(slug)
            }}
          />
        </CardTitle>
        <CardDescription>
          Each tenant gets its own isolated SQLite billing file plus a RADIUS
          namespace in the shared backend. NAS IPs are how RADIUS attributes
          traffic to a tenant.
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
        ) : tenants.length === 0 ? (
          <EmptyState
            icon={Server}
            title="No tenants yet"
            description="Create your first tenant to spin up its isolated billing SQLite file."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Tenant</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>NAS IPs</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="pr-6">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-medium">{t.name}</span>
                        <span className="text-muted-foreground font-mono text-xs">
                          {t.dbFile}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                        {t.slug}
                      </code>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={t.status} />
                    </TableCell>
                    <TableCell>
                      {t._count && t._count.nasIps > 0 ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge
                              variant="secondary"
                              className="cursor-help tabular-nums"
                            >
                              <Network className="size-3" />
                              {t._count.nasIps}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t.nasIps && t.nasIps.length > 0 ? (
                              <ul className="flex flex-col gap-0.5">
                                {t.nasIps.map((n) => (
                                  <li key={n.ip} className="font-mono text-xs">
                                    {n.ip}
                                    {n.label ? ` · ${n.label}` : ''}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              'No NAS IPs registered'
                            )}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.contactEmail ?? '—'}
                    </TableCell>
                    <TableCell className="pr-6 text-xs">
                      {formatDateTime(t.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Create Tenant dialog ────────────────────────────────────────────────────

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

function CreateTenantDialog({
  onCreated,
}: {
  onCreated: (slug: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState('')
  const [slug, setSlug] = React.useState('')
  const [slugTouched, setSlugTouched] = React.useState(false)
  const [contactEmail, setContactEmail] = React.useState('')
  const [nasIps, setNasIps] = React.useState<{ ip: string; label: string }[]>([
    { ip: '', label: '' },
  ])
  const [submitting, setSubmitting] = React.useState(false)

  // Auto-generate slug from name unless the user edited it manually.
  React.useEffect(() => {
    if (!slugTouched) setSlug(slugify(name))
  }, [name, slugTouched])

  function reset() {
    setName('')
    setSlug('')
    setSlugTouched(false)
    setContactEmail('')
    setNasIps([{ ip: '', label: '' }])
  }

  function addNasIp() {
    setNasIps((prev) => [...prev, { ip: '', label: '' }])
  }

  function removeNasIp(idx: number) {
    setNasIps((prev) => prev.filter((_, i) => i !== idx))
  }

  function updateNasIp(
    idx: number,
    field: 'ip' | 'label',
    value: string,
  ) {
    setNasIps((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Tenant name is required.')
      return
    }
    const finalSlug = slug.trim() || slugify(name)
    if (!/^[a-z0-9-]+$/.test(finalSlug) || finalSlug.length < 2) {
      toast.error('Slug must be lowercase, alphanumeric, with hyphens.')
      return
    }
    const cleanedNas = nasIps
      .map((n) => ({ ip: n.ip.trim(), label: n.label.trim() }))
      .filter((n) => n.ip.length > 0)
    if (cleanedNas.length === 0) {
      toast.error('Register at least one NAS IP.')
      return
    }
    if (contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
      toast.error('Contact email is not a valid address.')
      return
    }
    setSubmitting(true)
    try {
      const body: {
        name: string
        slug: string
        contactEmail?: string
        nasIps: { ip: string; label?: string }[]
      } = {
        name: name.trim(),
        slug: finalSlug,
        nasIps: cleanedNas.map((n) => ({
          ip: n.ip,
          ...(n.label ? { label: n.label } : {}),
        })),
      }
      if (contactEmail.trim()) body.contactEmail = contactEmail.trim()
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        tenant?: Tenant
        error?: string
        details?: { fieldErrors?: Record<string, { _errors?: string[] }> }
      }
      if (!res.ok || !json.tenant) {
        const fe = json.details?.fieldErrors
        const msgs = fe
          ? Object.entries(fe)
              .map(([k, v]) => `${k}: ${(v?._errors ?? []).join(', ')}`)
              .join(' · ')
          : undefined
        throw new Error(msgs || json.error || `Failed (${res.status})`)
      }
      toast.success('Tenant created', {
        description: `${json.tenant.name} (${json.tenant.slug}) — isolated billing DB initialized.`,
      })
      onCreated(json.tenant.slug)
      reset()
      setOpen(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not create tenant', { description: msg })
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
          className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
        >
          <Plus className="size-4" />
          New Tenant
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create tenant</DialogTitle>
          <DialogDescription>
            Provisions a new per-tenant SQLite billing file and registers the
            NAS IPs that map RADIUS traffic to this tenant.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-name">Name</Label>
            <Input
              id="t-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kampala WiFi Co"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-slug">Slug</Label>
            <Input
              id="t-slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true)
                setSlug(e.target.value)
              }}
              placeholder="auto-generated-from-name"
              className="font-mono"
            />
            <span className="text-muted-foreground text-xs">
              Used in <code className="font-mono">?tenant=slug</code> and as
              the RADIUS group prefix.
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-email">Contact email (optional)</Label>
            <Input
              id="t-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="ops@example.co.ug"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label>NAS IPs</Label>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={addNasIp}
              >
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              {nasIps.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={row.ip}
                    onChange={(e) => updateNasIp(idx, 'ip', e.target.value)}
                    placeholder="10.10.0.1"
                    className="font-mono"
                    inputMode="decimal"
                  />
                  <Input
                    value={row.label}
                    onChange={(e) => updateNasIp(idx, 'label', e.target.value)}
                    placeholder="Label (optional)"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => removeNasIp(idx)}
                    disabled={nasIps.length === 1}
                    aria-label={`Remove NAS IP #${idx + 1}`}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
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
                  Provisioning…
                </>
              ) : (
                'Create Tenant'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
