'use client'

import * as React from 'react'
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Gauge,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Server,
  Trash2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'

import { EmptyState, ErrorAlert } from './shared'
import { useApi } from './use-api'
import { formatDateTime, humanizeBytes, humanizeSeconds } from './format'

// ─── Types (mirror /api/radius-attributes response) ──────────────────────────

interface RadiusAttr {
  id: number
  attribute: string
  op: string
  value: string
}

interface RadiusGroup {
  groupname: string
  replies: RadiusAttr[]
  checks: RadiusAttr[]
}

interface RadiusStats {
  radCheckEntries: number
  radUserGroupEntries: number
  radAcctEntries: number
}

interface RadiusResp {
  tenant: { slug: string; name: string }
  groups: RadiusGroup[]
  stats: RadiusStats
}

// Common attribute suggestions surfaced in the add dialog datalist.
const COMMON_ATTRIBUTES = [
  'Session-Timeout',
  'Mikrotik-Total-Limit',
  'Mikrotik-Rate-Limit',
  'Simultaneous-Use',
  'Max-Daily-Session',
  'Max-Weekly-Session',
  'Max-Monthly-Session',
  'Max-All-Session',
  'Expiration',
  'Mikrotik-Advertise-Url',
  'Acct-Interim-Interval',
  'Idle-Timeout',
] as const

// Core plan attributes — deleting one breaks the plan's limits, so we warn.
const CORE_ATTRIBUTES = new Set(
  ['Session-Timeout', 'Mikrotik-Total-Limit', 'Expiration', 'Simultaneous-Use'].map((s) =>
    s.toLowerCase(),
  ),
)

// Operator options for FreeRADIUS radgroupreply/radgroupcheck rows.
const OPERATORS = ['=', ':=', '+=', '==', '!=', '>', '<', '>=', '<='] as const

// ─── Component ───────────────────────────────────────────────────────────────

interface RadiusAttributesViewProps {
  tenant: string
}

export function RadiusAttributesView({ tenant }: RadiusAttributesViewProps) {
  const url = `/api/radius-attributes?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<RadiusResp>(url, [tenant])
  const groups = data?.groups ?? []
  const stats = data?.stats

  const [addFor, setAddFor] = React.useState<RadiusGroup | null>(null)
  const [editing, setEditing] = React.useState<{
    attr: RadiusAttr
    kind: 'reply' | 'check'
    groupname: string
  } | null>(null)
  const [deleting, setDeleting] = React.useState<{
    attr: RadiusAttr
    kind: 'reply' | 'check'
    groupname: string
  } | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gauge className="size-4 text-emerald-600 dark:text-emerald-400" />
          RADIUS Group Attributes
        </CardTitle>
        <CardDescription>
          The FreeRADIUS policy for this tenant —{' '}
          <code className="font-mono">radgroupreply</code> limits (Session-Timeout,
          Mikrotik-Total-Limit) plus{' '}
          <code className="font-mono">radgroupcheck</code> Expiration rules.
          Reply attributes are sent in Access-Accept packets; check attributes
          are evaluated during authentication.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? (
          <ErrorAlert message={error} />
        ) : loading ? (
          <>
            <Skeleton className="h-16 w-full" />
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </>
        ) : groups.length === 0 ? (
          <EmptyState
            icon={Gauge}
            title="No RADIUS groups provisioned yet"
            description="Groups are created automatically when you add a plan. Each plan gets a matching group with Session-Timeout and Mikrotik-Total-Limit reply attributes."
          />
        ) : (
          <>
            <StatsRow stats={stats} />
            <Accordion
              type="multiple"
              className="flex flex-col gap-2"
              defaultValue={groups.slice(0, 1).map((g) => g.groupname)}
            >
              {groups.map((g) => (
                <GroupAccordionItem
                  key={g.groupname}
                  group={g}
                  tenant={tenant}
                  onAdd={() => setAddFor(g)}
                  onEdit={(attr, kind) =>
                    setEditing({ attr, kind, groupname: g.groupname })
                  }
                  onDelete={(attr, kind) =>
                    setDeleting({ attr, kind, groupname: g.groupname })
                  }
                />
              ))}
            </Accordion>
          </>
        )}
      </CardContent>

      <AddAttrDialog
        tenant={tenant}
        group={addFor}
        onOpenChange={(v) => {
          if (!v) setAddFor(null)
        }}
        onAdded={refetch}
      />
      <EditAttrDialog
        tenant={tenant}
        target={editing}
        onOpenChange={(v) => {
          if (!v) setEditing(null)
        }}
        onSaved={refetch}
      />
      <DeleteAttrDialog
        tenant={tenant}
        target={deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(null)
        }}
        onDeleted={refetch}
      />
    </Card>
  )
}

// ─── Stats row ───────────────────────────────────────────────────────────────

function StatsRow({ stats }: { stats: RadiusStats | undefined }) {
  if (!stats) return null
  const items: {
    icon: React.ComponentType<{ className?: string }>
    label: string
    value: number
    hint: string
  }[] = [
    {
      icon: ListChecks,
      label: 'radcheck',
      value: stats.radCheckEntries,
      hint: 'voucher credentials + Expiration',
    },
    {
      icon: Users,
      label: 'radusergroup',
      value: stats.radUserGroupEntries,
      hint: 'voucher → plan group mappings',
    },
    {
      icon: Activity,
      label: 'radacct',
      value: stats.radAcctEntries,
      hint: 'accounting sessions recorded',
    },
  ]
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {items.map((it) => (
        <div
          key={it.label}
          className="bg-muted/40 flex items-center gap-3 rounded-lg border px-3 py-2.5"
        >
          <div className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20 flex size-9 shrink-0 items-center justify-center rounded-md ring-1">
            <it.icon className="size-4" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="text-muted-foreground truncate text-[10px] font-medium uppercase tracking-wide">
              {it.label}
            </span>
            <span className="text-foreground text-lg font-semibold tabular-nums">
              {it.value.toLocaleString()}
            </span>
            <span className="text-muted-foreground truncate text-[11px]">
              {it.hint}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Group accordion item ────────────────────────────────────────────────────

function GroupAccordionItem({
  group,
  tenant,
  onAdd,
  onEdit,
  onDelete,
}: {
  group: RadiusGroup
  tenant: string
  onAdd: () => void
  onEdit: (attr: RadiusAttr, kind: 'reply' | 'check') => void
  onDelete: (attr: RadiusAttr, kind: 'reply' | 'check') => void
}) {
  // `tenant` is used implicitly via parent refetch — keeping the prop in
  // the signature for clarity (no per-row fetches here).
  void tenant
  return (
    <AccordionItem
      value={group.groupname}
      className="bg-card has-focus-visible:border-emerald-500/40 rounded-md border px-3"
    >
      <AccordionTrigger className="hover:no-underline">
        <div className="flex w-full items-center justify-between gap-3 pr-3 text-left">
          <div className="flex min-w-0 flex-col gap-0.5">
            <code className="text-foreground font-mono text-sm font-medium break-all">
              {group.groupname}
            </code>
            <span className="text-muted-foreground text-xs">
              {group.replies.length} repl{group.replies.length === 1 ? 'y' : 'ies'}{' '}
              · {group.checks.length} check
              {group.checks.length === 1 ? '' : 's'}
            </span>
          </div>
          <Badge
            variant="secondary"
            className="hidden sm:inline-flex shrink-0"
          >
            group
          </Badge>
        </div>
      </AccordionTrigger>
      <AccordionContent className="flex flex-col gap-4 pt-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
              Reply attributes
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2 text-xs"
              onClick={onAdd}
            >
              <Plus className="size-3.5" />
              Add attribute
            </Button>
          </div>
          {group.replies.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {group.replies.map((r) => (
                <li key={`${r.id}-${r.attribute}`}>
                  <AttrRow
                    attr={r}
                    kind="reply"
                    onEdit={() => onEdit(r, 'reply')}
                    onDelete={() => onDelete(r, 'reply')}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-xs">
              No reply attributes — clients in this group will receive default
              limits only.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
              Check attributes
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2 text-xs"
              onClick={onAdd}
            >
              <Plus className="size-3.5" />
              Add attribute
            </Button>
          </div>
          {group.checks.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {group.checks.map((c) => (
                <li key={`${c.id}-${c.attribute}`}>
                  <AttrRow
                    attr={c}
                    kind="check"
                    onEdit={() => onEdit(c, 'check')}
                    onDelete={() => onDelete(c, 'check')}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-xs">
              No check attributes — authentication will not enforce additional
              conditions on this group.
            </p>
          )}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}

// ─── Attribute row ───────────────────────────────────────────────────────────

function AttrRow({
  attr,
  kind,
  onEdit,
  onDelete,
}: {
  attr: RadiusAttr
  kind: 'reply' | 'check'
  onEdit: () => void
  onDelete: () => void
}) {
  const { displayValue, hint } = humanizeAttr(attr)
  const isCheck = kind === 'check'
  return (
    <div className="bg-muted/40 flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
      <span
        className={
          isCheck
            ? 'text-amber-600 dark:text-amber-400 shrink-0'
            : 'text-emerald-600 dark:text-emerald-400 shrink-0'
        }
      >
        {isCheck ? (
          <CalendarClock className="size-3.5" />
        ) : (
          <Server className="size-3.5" />
        )}
      </span>
      <code className="text-foreground font-mono text-xs font-medium">
        {attr.attribute}
      </code>
      <span className="text-muted-foreground font-mono text-xs">{attr.op}</span>
      <code className="text-foreground font-mono text-xs break-all">
        {displayValue}
      </code>
      {hint ? (
        <span className="text-muted-foreground ml-1 hidden truncate text-xs sm:inline">
          → {hint}
        </span>
      ) : null}
      <div className="ml-auto flex items-center gap-0.5">
        <Button
          size="sm"
          variant="ghost"
          className="hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 h-7 w-7 p-0"
          onClick={onEdit}
          aria-label={`Edit ${attr.attribute}`}
          title="Edit attribute"
        >
          <Pencil className="size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 w-7 p-0"
          onClick={onDelete}
          aria-label={`Delete ${attr.attribute}`}
          title="Delete attribute"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

// Convert an attribute's raw value into a human-readable form when we
// recognize the attribute name. Falls back to the raw string for anything we
// don't know how to humanize.
function humanizeAttr(attr: RadiusAttr): {
  displayValue: string
  hint?: string
} {
  const lower = attr.attribute.toLowerCase()
  // Session-Timeout is in seconds.
  if (lower === 'session-timeout') {
    const n = Number(attr.value)
    if (Number.isFinite(n) && n > 0) {
      return { displayValue: attr.value, hint: humanizeSeconds(n) }
    }
  }
  // Mikrotik-Total-Limit is in bytes.
  if (lower === 'mikrotik-total-limit') {
    const n = Number(attr.value)
    if (Number.isFinite(n) && n >= 0) {
      const humanized = humanizeBytes(n)
      return { displayValue: attr.value, hint: humanized === '—' ? undefined : humanized }
    }
  }
  // Expiration is a date string in FreeRADIUS's "day mon DD HH:MM:SS YYYY" or
  // ISO-ish format. Show a friendly date.
  if (lower === 'expiration') {
    const parsed = tryParseRadiusDate(attr.value)
    if (parsed) {
      return { displayValue: attr.value, hint: formatDateTime(parsed) }
    }
  }
  return { displayValue: attr.value }
}

// Best-effort parse of FreeRADIUS Expiration values. The default format is
// "Day Mon DD HH:MM:SS YYYY" (e.g. "Sun Jan 5 23:59:59 2026"), but the
// backend may also store ISO strings. We try several formats before giving up.
function tryParseRadiusDate(value: string): string | null {
  if (!value) return null
  // ISO-ish?
  const iso = new Date(value)
  if (!Number.isNaN(iso.getTime())) {
    return iso.toISOString()
  }
  // FreeRADIUS default: "Day Mon DD HH:MM:SS YYYY" — Date can parse this in
  // V8 but the day-of-week prefix sometimes throws it off. Strip it.
  const parts = value.split(/\s+/)
  if (parts.length >= 5) {
    // Drop the leading weekday token.
    const rest = parts.slice(1).join(' ')
    const d = new Date(rest)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  return null
}

// ─── Add attribute dialog ────────────────────────────────────────────────────

function AddAttrDialog({
  tenant,
  group,
  onOpenChange,
  onAdded,
}: {
  tenant: string
  group: RadiusGroup | null
  onOpenChange: (v: boolean) => void
  onAdded: () => void
}) {
  const [type, setType] = React.useState<'reply' | 'check'>('reply')
  const [attribute, setAttribute] = React.useState('')
  const [op, setOp] = React.useState('=')
  const [value, setValue] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  // Reset form whenever the dialog opens for a fresh group.
  React.useEffect(() => {
    if (group) {
      setType('reply')
      setAttribute('')
      setOp('=')
      setValue('')
    }
  }, [group])

  // Operator defaults: "=" for reply, ":=" for check.
  React.useEffect(() => {
    setOp(type === 'reply' ? '=' : ':=')
  }, [type])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!group) return
    const trimmedAttr = attribute.trim()
    if (!trimmedAttr) {
      toast.error('Attribute name is required.')
      return
    }
    if (!value.trim()) {
      toast.error('Value is required.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/radius-attributes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenantSlug: tenant,
          groupname: group.groupname,
          type,
          attribute: trimmedAttr,
          op,
          value: value.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        attribute?: RadiusAttr
        error?: string
      }
      if (!res.ok || !json.attribute) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Attribute added', {
        description: `${trimmedAttr} ${op} ${value.trim()} · ${group.groupname}`,
      })
      onAdded()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not add attribute', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={!!group} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add RADIUS attribute</DialogTitle>
          <DialogDescription>
            Add a reply or check attribute to{' '}
            <code className="font-mono">{group?.groupname}</code>. Reply
            attributes are sent in Access-Accept packets; check attributes are
            evaluated during authentication.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <datalist id="common-attrs">
            {COMMON_ATTRIBUTES.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="add-attr-type">Type</Label>
            <Select
              value={type}
              onValueChange={(v) => setType(v as 'reply' | 'check')}
            >
              <SelectTrigger id="add-attr-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reply">Reply (Access-Accept)</SelectItem>
                <SelectItem value="check">Check (auth condition)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="add-attr-name">Attribute name</Label>
            <Input
              id="add-attr-name"
              list="common-attrs"
              value={attribute}
              onChange={(e) => setAttribute(e.target.value)}
              placeholder="e.g. Mikrotik-Rate-Limit"
              autoFocus
            />
            <span className="text-muted-foreground text-xs">
              Common attributes appear as suggestions. Use the exact FreeRADIUS
              dictionary name.
            </span>
          </div>
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-attr-op">Operator</Label>
              <Select value={op} onValueChange={setOp}>
                <SelectTrigger id="add-attr-op" className="w-full font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPERATORS.map((o) => (
                    <SelectItem key={o} value={o} className="font-mono">
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-attr-value">Value</Label>
              <Input
                id="add-attr-value"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={
                  type === 'reply'
                    ? 'e.g. 5M/5M, 2M/2M 0/0 0/0'
                    : 'e.g. ==admin'
                }
                className="font-mono text-sm"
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
                  Adding…
                </>
              ) : (
                'Add Attribute'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Edit attribute dialog ───────────────────────────────────────────────────

function EditAttrDialog({
  tenant,
  target,
  onOpenChange,
  onSaved,
}: {
  tenant: string
  target: {
    attr: RadiusAttr
    kind: 'reply' | 'check'
    groupname: string
  } | null
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  const [op, setOp] = React.useState('=')
  const [value, setValue] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (!target) return
    setOp(target.attr.op)
    setValue(target.attr.value)
  }, [target])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return
    if (!value.trim()) {
      toast.error('Value is required.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch(
        `/api/radius-attributes/${target.attr.id}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            tenantSlug: tenant,
            type: target.kind,
            op,
            value: value.trim(),
          }),
        },
      )
      const json = (await res.json().catch(() => ({}))) as {
        attribute?: RadiusAttr
        error?: string
      }
      if (!res.ok || !json.attribute) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Attribute updated', {
        description: `${target.attr.attribute} ${op} ${value.trim()}`,
      })
      onSaved()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not update attribute', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit attribute</DialogTitle>
          <DialogDescription>
            Update the operator and value. The attribute name and group are not
            editable — delete and re-create to change those.
          </DialogDescription>
        </DialogHeader>
        {target ? (
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1.5">
              <Label>Attribute</Label>
              <div className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <Badge
                  variant="secondary"
                  className="text-[10px] uppercase tracking-wide"
                >
                  {target.kind}
                </Badge>
                <code className="text-foreground font-mono text-xs font-medium">
                  {target.attr.attribute}
                </code>
                <span className="text-muted-foreground text-xs">
                  in <code className="font-mono">{target.groupname}</code>
                </span>
              </div>
            </div>
            <div className="grid grid-cols-[7rem_1fr] gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-attr-op">Operator</Label>
                <Select value={op} onValueChange={setOp}>
                  <SelectTrigger id="edit-attr-op" className="w-full font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPERATORS.map((o) => (
                      <SelectItem key={o} value={o} className="font-mono">
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-attr-value">Value</Label>
                <Input
                  id="edit-attr-value"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="font-mono text-sm"
                  autoFocus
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
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// ─── Delete attribute dialog ─────────────────────────────────────────────────

function DeleteAttrDialog({
  tenant,
  target,
  onOpenChange,
  onDeleted,
}: {
  tenant: string
  target: {
    attr: RadiusAttr
    kind: 'reply' | 'check'
    groupname: string
  } | null
  onOpenChange: (v: boolean) => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = React.useState(false)
  const isCore = target
    ? CORE_ATTRIBUTES.has(target.attr.attribute.toLowerCase())
    : false

  async function handleDelete() {
    if (!target) return
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/radius-attributes/${target.attr.id}?tenant=${encodeURIComponent(tenant)}&type=${target.kind}`,
        { method: 'DELETE' },
      )
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok) {
        throw new Error(json.error || `Failed (${res.status})`)
      }
      toast.success('Attribute removed', {
        description: `${target.attr.attribute} from ${target.groupname}`,
      })
      onDeleted()
      onOpenChange(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('Could not delete attribute', { description: msg })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={!!target} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete RADIUS attribute?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <span className="flex flex-col gap-2">
              <span>
                Remove{' '}
                <code className="text-foreground font-mono">
                  {target?.attr.attribute}
                </code>{' '}
                <span className="text-muted-foreground font-mono">
                  {target?.attr.op}
                </span>{' '}
                <code className="text-foreground font-mono">
                  {target?.attr.value}
                </code>{' '}
                from <code className="font-mono">{target?.groupname}</code>?
              </span>
              <span>This cannot be undone.</span>
              {isCore ? (
                <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 mt-1">
                  <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" />
                  <AlertTitle className="text-amber-700 dark:text-amber-300">
                    Core plan attribute
                  </AlertTitle>
                  <AlertDescription className="text-amber-700/90 dark:text-amber-300/90">
                    This is a core plan attribute. Deleting it may break the
                    plan&apos;s limits — edit the plan instead to change
                    Session-Timeout, data limit, or Expiration.
                  </AlertDescription>
                </Alert>
              ) : null}
            </span>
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
              'Delete Attribute'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
