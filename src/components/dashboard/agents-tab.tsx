'use client'

import * as React from 'react'
import {
  AlertCircle, CheckCircle2, Lock, Pencil, Plus, Phone, Mail,
  Loader2, Trash2, User, Users, Wallet,
} from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'

import { EmptyState, ErrorAlert } from './shared'
import { useApi } from './use-api'
import { formatCurrency } from './format'

interface Agent {
  id: string; name: string; phone: string; email: string | null
  status: string; commissionRate: number; floatBalance: number
  totalSales: number; totalCommission: number; saleCount: number
  hasPassword: boolean; notes: string | null; createdAt: string
}

interface AgentsResp { agents: Agent[] }

export function AgentsTab({ tenant }: { tenant: string }) {
  const url = `/api/agents?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<AgentsResp>(url, [tenant])
  const [adding, setAdding] = React.useState(false)
  const [editing, setEditing] = React.useState<Agent | null>(null)
  const [deleting, setDeleting] = React.useState<Agent | null>(null)
  const [topUp, setTopUp] = React.useState<Agent | null>(null)
  const agents = data?.agents ?? []
  const totalFloat = agents.reduce((s, a) => s + a.floatBalance, 0)
  const totalSales = agents.reduce((s, a) => s + a.totalSales, 0)
  const totalCommission = agents.reduce((s, a) => s + a.totalCommission, 0)
  const activeCount = agents.filter((a) => a.status === 'active').length

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard icon={Users} label="Agents" value={String(agents.length)} sub={`${activeCount} active`} />
        <SummaryCard icon={Wallet} label="Total float" value={formatCurrency(totalFloat)} sub="prepaid credit" />
        <SummaryCard icon={CheckCircle2} label="Total sales" value={String(totalSales)} sub="all-time" />
        <SummaryCard icon={Wallet} label="Commission" value={formatCurrency(totalCommission)} sub="earned" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><Users className="size-4 text-emerald-600 dark:text-emerald-400" />Agents (Resellers)</span>
            <Button size="sm" onClick={() => setAdding(true)} className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"><Plus className="size-4" />Add Agent</Button>
          </CardTitle>
          <CardDescription>Agents are resellers who sell vouchers on your behalf. They earn commission per sale and use prepaid float to buy vouchers at wholesale price.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {error ? <div className="px-6"><ErrorAlert message={error} /></div>
          : loading ? <div className="space-y-2 px-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          : agents.length === 0 ? <EmptyState icon={Users} title="No agents yet" description="Add an agent to start tracking reseller sales, commissions, and float balances." />
          : (
            <div className="max-h-[28rem] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="pl-6">Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Commission</TableHead>
                    <TableHead>Float balance</TableHead>
                    <TableHead>Sales</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-6 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="pl-6">
                        <div className="flex flex-col">
                          <span className="font-medium">{a.name}</span>
                          {a.email ? <span className="text-muted-foreground text-xs flex items-center gap-1"><Mail className="size-2.5" />{a.email}</span> : null}
                        </div>
                      </TableCell>
                      <TableCell><span className="font-mono text-xs flex items-center gap-1"><Phone className="size-3 text-muted-foreground" />{a.phone}</span></TableCell>
                      <TableCell><Badge variant="secondary" className="font-mono text-xs">{(a.commissionRate * 100).toFixed(0)}%</Badge></TableCell>
                      <TableCell><span className={`font-mono text-sm font-medium ${a.floatBalance > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>{formatCurrency(a.floatBalance)}</span></TableCell>
                      <TableCell className="text-sm">{a.saleCount > 0 ? <span>{a.saleCount} sales · {formatCurrency(a.totalCommission)}</span> : <span className="text-muted-foreground text-xs">—</span>}</TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {a.status === 'active' ? <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 w-fit">active</Badge> : <Badge className="border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-300 w-fit">{a.status}</Badge>}
                          {a.hasPassword ? <Badge variant="secondary" className="text-[9px] w-fit"><Lock className="size-2" />login enabled</Badge> : <Badge variant="secondary" className="text-[9px] w-fit text-amber-600 dark:text-amber-400">no login</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" className="h-8" onClick={() => setTopUp(a)} title="Top up float"><Wallet className="size-3.5" /></Button>
                          <Button size="sm" variant="ghost" className="hover:bg-emerald-500/10 hover:text-emerald-600 h-8 w-8 p-0" onClick={() => setEditing(a)} title="Edit"><Pencil className="size-3.5" /></Button>
                          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0" onClick={() => setDeleting(a)} title="Delete"><Trash2 className="size-3.5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      <AddAgentDialog tenant={tenant} open={adding} onOpenChange={setAdding} onAdded={refetch} />
      {editing ? <EditAgentDialog tenant={tenant} agent={editing} open={!!editing} onOpenChange={(v) => !v && setEditing(null)} onSaved={refetch} /> : null}
      {topUp ? <TopUpDialog tenant={tenant} agent={topUp} open={!!topUp} onOpenChange={(v) => !v && setTopUp(null)} onDone={refetch} /> : null}
      {deleting ? <DeleteAgentDialog tenant={tenant} agent={deleting} onOpenChange={(v) => !v && setDeleting(null)} onDeleted={refetch} /> : null}
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, sub }: { icon: React.ElementType; label: string; value: string; sub: string }) {
  return (<Card><CardContent className="p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="size-3" />{label}</div><div className="text-lg font-bold mt-1">{value}</div><div className="text-[10px] text-muted-foreground">{sub}</div></CardContent></Card>)
}

function AddAgentDialog({ tenant, open, onOpenChange, onAdded }: { tenant: string; open: boolean; onOpenChange: (v: boolean) => void; onAdded: () => void }) {
  const [name, setName] = React.useState(''); const [phone, setPhone] = React.useState(''); const [email, setEmail] = React.useState(''); const [commissionRate, setCommissionRate] = React.useState('10'); const [notes, setNotes] = React.useState(''); const [submitting, setSubmitting] = React.useState(false)
  function reset() { setName(''); setPhone(''); setEmail(''); setCommissionRate('10'); setNotes('') }
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Name is required'); return }
    if (!phone.trim() || phone.length < 8) { toast.error('Valid phone required'); return }
    setSubmitting(true)
    try {
      const res = await fetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tenant, name: name.trim(), phone: phone.trim(), email: email.trim() || null, commissionRate: parseFloat(commissionRate) / 100, notes: notes.trim() || null }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `Failed (${res.status})`)
      toast.success('Agent created', { description: `${name} added.` })
      onAdded(); reset(); onOpenChange(false)
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed') } finally { setSubmitting(false) }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><User className="size-4" />Add Agent</DialogTitle><DialogDescription>Create a new reseller agent.</DialogDescription></DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <div className="space-y-1.5"><Label htmlFor="agent-name">Name *</Label><Input id="agent-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kamwokya Kiosk" autoFocus /></div>
          <div className="space-y-1.5"><Label htmlFor="agent-phone">Phone (mobile money) *</Label><Input id="agent-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0701234567 or +256701234567" className="font-mono" /></div>
          <div className="space-y-1.5"><Label htmlFor="agent-email">Email (optional)</Label><Input id="agent-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="agent-commission">Commission rate (%)</Label><Input id="agent-commission" type="number" min="0" max="100" step="1" value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="agent-notes">Notes (optional)</Label><Textarea id="agent-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
          <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button><Button type="submit" disabled={submitting} className="bg-emerald-600 text-white hover:bg-emerald-600/90">{submitting ? <Loader2 className="size-4 animate-spin" /> : null}Create Agent</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EditAgentDialog({ tenant, agent, open, onOpenChange, onSaved }: { tenant: string; agent: Agent; open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void }) {
  const [name, setName] = React.useState(agent.name); const [phone, setPhone] = React.useState(agent.phone); const [email, setEmail] = React.useState(agent.email ?? ''); const [status, setStatus] = React.useState(agent.status); const [commissionRate, setCommissionRate] = React.useState(String(agent.commissionRate * 100)); const [notes, setNotes] = React.useState(agent.notes ?? ''); const [password, setPassword] = React.useState(''); const [submitting, setSubmitting] = React.useState(false)
  React.useEffect(() => { setName(agent.name); setPhone(agent.phone); setEmail(agent.email ?? ''); setStatus(agent.status); setCommissionRate(String(agent.commissionRate * 100)); setNotes(agent.notes ?? ''); setPassword('') }, [agent])
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setSubmitting(true)
    try {
      const body: Record<string, unknown> = { name: name.trim(), phone: phone.trim(), email: email.trim() || null, status, commissionRate: parseFloat(commissionRate) / 100, notes: notes.trim() || null }
      if (password.trim()) body.password = password.trim()
      const res = await fetch(`/api/agents/${agent.id}?tenant=${encodeURIComponent(tenant)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `Failed (${res.status})`)
      toast.success('Agent updated', { description: password.trim() ? `${name} saved. Password set — agent can log in at /?agent=${tenant}` : `${name} saved.` })
      onSaved(); onOpenChange(false)
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed') } finally { setSubmitting(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Pencil className="size-4" />Edit Agent</DialogTitle><DialogDescription>Update agent details, status, or commission rate.</DialogDescription></DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <div className="space-y-1.5"><Label htmlFor="edit-name">Name</Label><Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-phone">Phone</Label><Input id="edit-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="font-mono" /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-email">Email</Label><Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="edit-status">Status</Label><Select value={status} onValueChange={setStatus}><SelectTrigger id="edit-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended</SelectItem><SelectItem value="pending">Pending</SelectItem><SelectItem value="archived">Archived</SelectItem></SelectContent></Select></div>
            <div className="space-y-1.5"><Label htmlFor="edit-commission">Commission (%)</Label><Input id="edit-commission" type="number" min="0" max="100" step="1" value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="edit-notes">Notes</Label><Textarea id="edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-password" className="flex items-center gap-1.5"><Lock className="size-3" />Agent login password {agent.hasPassword ? '(leave blank to keep)' : '(set to enable portal login)'}</Label>
            <Input id="edit-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={agent.hasPassword ? '•••••••• (unchanged)' : 'Set a password'} />
            {agent.hasPassword ? <span className="text-xs text-emerald-600 dark:text-emerald-400">✓ Password set — agent can log in at /?agent={tenant}</span> : <span className="text-xs text-amber-600 dark:text-amber-400">No password — set one to enable portal access</span>}
          </div>
          <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button><Button type="submit" disabled={submitting} className="bg-emerald-600 text-white hover:bg-emerald-600/90">{submitting ? <Loader2 className="size-4 animate-spin" /> : null}Save Changes</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TopUpDialog({ tenant, agent, open, onOpenChange, onDone }: { tenant: string; agent: Agent; open: boolean; onOpenChange: (v: boolean) => void; onDone: () => void }) {
  const [amount, setAmount] = React.useState(''); const [mode, setMode] = React.useState<'topup' | 'deduct'>('topup'); const [submitting, setSubmitting] = React.useState(false)
  React.useEffect(() => { setAmount(''); setMode('topup') }, [agent])
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); const amt = parseInt(amount, 10)
    if (isNaN(amt) || amt <= 0) { toast.error('Enter a valid amount'); return }
    setSubmitting(true)
    try {
      const adjustment = mode === 'topup' ? amt : -amt
      const res = await fetch(`/api/agents/${agent.id}?tenant=${encodeURIComponent(tenant)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ floatAdjustment: adjustment }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `Failed (${res.status})`)
      toast.success(mode === 'topup' ? 'Float topped up' : 'Float deducted', { description: `${agent.name}: ${formatCurrency(amt)} ${mode === 'topup' ? 'added' : 'deducted'}. Balance: ${formatCurrency(json.agent.floatBalance)}` })
      onDone(); onOpenChange(false)
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed') } finally { setSubmitting(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-sm">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Wallet className="size-4" />Float — {agent.name}</DialogTitle><DialogDescription>Current balance: <strong>{formatCurrency(agent.floatBalance)}</strong></DialogDescription></DialogHeader>
      <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <div className="space-y-1.5"><Label>Action</Label><Select value={mode} onValueChange={(v) => setMode(v as 'topup' | 'deduct')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="topup">Top up (add credit)</SelectItem><SelectItem value="deduct">Deduct (withdraw)</SelectItem></SelectContent></Select></div>
        <div className="space-y-1.5"><Label htmlFor="topup-amount">Amount (USh)</Label><Input id="topup-amount" type="number" min="1" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /><div className="flex gap-1 flex-wrap">{[10000, 50000, 100000].map((p) => <Button key={p} type="button" size="sm" variant="outline" className="h-6 text-xs" onClick={() => setAmount(String(p))}>+{formatCurrency(p)}</Button>)}</div></div>
        <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button><Button type="submit" disabled={submitting} className="bg-emerald-600 text-white hover:bg-emerald-600/90">{submitting ? <Loader2 className="size-4 animate-spin" /> : null}{mode === 'topup' ? 'Top Up' : 'Deduct'}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  )
}

function DeleteAgentDialog({ tenant, agent, onOpenChange, onDeleted }: { tenant: string; agent: Agent; onOpenChange: (v: boolean) => void; onDeleted: () => void }) {
  const [deleting, setDeleting] = React.useState(false)
  async function handleDelete() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/agents/${agent.id}?tenant=${encodeURIComponent(tenant)}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `Failed (${res.status})`)
      toast.success('Agent deleted', { description: `${agent.name} removed.` })
      onDeleted(); onOpenChange(false)
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed') } finally { setDeleting(false) }
  }
  return (
    <AlertDialog open={!!agent} onOpenChange={onOpenChange}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Delete agent "{agent.name}"?</AlertDialogTitle><AlertDialogDescription>Agents with sales history cannot be deleted (suspend or archive instead). Phone {agent.phone} will be available for reuse.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-red-600 text-white hover:bg-red-600/90">{deleting ? <Loader2 className="size-4 animate-spin" /> : null}Delete Agent</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
  )
}
