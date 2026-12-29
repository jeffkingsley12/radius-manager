'use client'

import * as React from 'react'
import { Plus, TicketCheck } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { EmptyState, ErrorAlert, ProviderBadge } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import {
  formatCurrency,
  formatDateTime,
  formatVoucherCode,
  type Voucher,
} from './format'
import { PrepaidCreditsCard } from './prepaid-credits-card'
import { ManualVoucherDialog } from './manual-voucher-dialog'

interface VouchersTabProps {
  tenant: string
}

export function VouchersTab({ tenant }: VouchersTabProps) {
  const { currency } = useCurrency()
  const url = `/api/vouchers?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error, refetch } = useApi<{ vouchers: Voucher[] }>(url, [
    tenant,
  ])
  const vouchers = data?.vouchers ?? []
  const [showManual, setShowManual] = React.useState(false)

  return (
    <div className="flex flex-col gap-6">
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <TicketCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
            Vouchers
          </span>
          <Button
            size="sm"
            onClick={() => setShowManual(true)}
            className="bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-500/90"
          >
            <Plus className="size-4" />
            Generate Vouchers
          </Button>
        </CardTitle>
        <CardDescription>
          Issued voucher codes live in the shared RADIUS tables. Each code is a
          FreeRADIUS username backed by a Cleartext-Password + Expiration pair.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {error ? (
          <div className="px-6">
            <ErrorAlert message={error} />
          </div>
        ) : loading ? (
          <div className="max-h-[60vh] space-y-2 overflow-y-auto px-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : vouchers.length === 0 ? (
          <EmptyState
            icon={TicketCheck}
            title="No vouchers issued yet"
            description="Vouchers are minted when payments succeed. Try simulating one from the Overview tab."
          />
        ) : (
          <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead className="pl-6">Code</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Purchased</TableHead>
                  <TableHead className="pr-6">Expires</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vouchers.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="pl-6">
                      <code className="bg-muted rounded px-2 py-1 font-mono text-sm font-semibold tracking-wider">
                        {formatVoucherCode(v.code)}
                      </code>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{v.phone}</TableCell>
                    <TableCell>{v.planName}</TableCell>
                    <TableCell>
                      <ProviderBadge provider={v.provider} />
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatCurrency(v.amountUgx, currency)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatDateTime(v.purchasedAt)}
                    </TableCell>
                    <TableCell className="pr-6 text-xs">
                      {formatDateTime(v.expiration)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
    <PrepaidCreditsCard tenant={tenant} />
    <ManualVoucherDialog
      tenant={tenant}
      open={showManual}
      onOpenChange={setShowManual}
      onGenerated={refetch}
    />
    </div>
  )
}
