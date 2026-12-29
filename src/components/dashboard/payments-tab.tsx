'use client'

import { Wallet } from 'lucide-react'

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
  type Payment,
} from './format'

interface PaymentsTabProps {
  tenant: string
}

export function PaymentsTab({ tenant }: PaymentsTabProps) {
  const { currency } = useCurrency()
  const url = `/api/payments?tenant=${encodeURIComponent(tenant)}`
  const { data, loading, error } = useApi<{ payments: Payment[] }>(url, [
    tenant,
  ])
  const payments = data?.payments ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-4 text-emerald-600 dark:text-emerald-400" />
          Payments
        </CardTitle>
        <CardDescription>
          Completed and refunded mobile-money payments. The transaction ID is
          the idempotency key — a webhook replay never mints a duplicate
          voucher.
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
        ) : payments.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No payments recorded"
            description="Payment records are written atomically with voucher minting inside a Prisma transaction."
          />
        ) : (
          <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead className="pl-6">Transaction</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Voucher</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead className="pr-6">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="pl-6">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <code className="text-muted-foreground cursor-help font-mono text-xs">
                            {truncateId(p.transactionId)}
                          </code>
                        </TooltipTrigger>
                        <TooltipContent>{p.transactionId}</TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{p.phone}</TableCell>
                    <TableCell>
                      <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wider">
                        {formatVoucherCode(p.voucher)}
                      </code>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatCurrency(p.amountUgx, currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell>
                      <ProviderBadge provider={p.provider} />
                    </TableCell>
                    <TableCell className="pr-6 text-xs">
                      {formatDateTime(p.createdAt)}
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
