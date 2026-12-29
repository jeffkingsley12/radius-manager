'use client'

import * as React from 'react'
import { Receipt } from 'lucide-react'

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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

import { EmptyState, ErrorAlert, ProviderBadge, StatusBadge } from './shared'
import { useApi } from './use-api'
import { useCurrency } from './currency-context'
import {
  formatCurrency,
  formatDateTime,
  formatVoucherCode,
  truncateId,
  type Order,
} from './format'

interface OrdersTabProps {
  tenant: string
}

export function OrdersTab({ tenant }: OrdersTabProps) {
  const { currency } = useCurrency()
  const url = `/api/orders?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error } = useApi<{ orders: Order[] }>(url, [tenant])
  const orders = data?.orders ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Receipt className="size-4 text-emerald-600 dark:text-emerald-400" />
          Orders
        </CardTitle>
        <CardDescription>
          Each payment attempt creates a pending order. Orders transition
          pending → completed (with a minted voucher) or → failed.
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
        ) : orders.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No orders yet"
            description="Orders are created automatically when payments are initiated."
          />
        ) : (
          <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead className="pl-6">Transaction</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Voucher</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="pr-6">Completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="pl-6">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <code className="text-muted-foreground cursor-help font-mono text-xs">
                            {truncateId(o.transactionId)}
                          </code>
                        </TooltipTrigger>
                        <TooltipContent>{o.transactionId}</TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{o.phone}</TableCell>
                    <TableCell>{o.planName}</TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell>
                      {o.voucher ? (
                        <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wider">
                          {formatVoucherCode(o.voucher)}
                        </code>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <ProviderBadge provider={o.provider} />
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {o.amountUgx != null ? formatCurrency(o.amountUgx, currency) : '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatDateTime(o.createdAt)}
                    </TableCell>
                    <TableCell className="pr-6 text-xs">
                      {formatDateTime(o.completedAt)}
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
