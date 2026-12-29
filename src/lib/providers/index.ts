// Payment provider abstraction.
//
// MTN MoMo Collections and Airtel Money have different webhook shapes,
// header conventions, and signature schemes. The /payments/callback route
// dispatches to the right provider based on the ?provider= query param (or
// a header), and each provider implements this interface to return a
// normalized event. The route then does the tenant-scoped, idempotent voucher
// minting without caring which provider the event came from.

export interface PaymentEvent {
  transactionId: string // provider's reference — used as the idempotency key
  phone: string // customer MSISDN, E.164 or local format
  amountUgx: number
  status: 'SUCCESSFUL' | 'FAILED' | 'PENDING'
  raw: unknown // original payload for audit
}

export interface InitiateArgs {
  phone: string
  amountUgx: number
  transactionId: string // our reference, passed as externalId/payeeNote
  planName: string
  tenantSlug: string
}

export interface PaymentProvider {
  name: 'mtn' | 'airtel'

  // Verify the webhook's authenticity and extract a normalized event.
  // Throws on verification failure — the route treats throw = 401.
  verifyWebhook(headers: Headers, rawBody: string): PaymentEvent

  // Initiate an STK push / payment request to the customer's phone.
  // In the sandbox this is a no-op stub that just logs; in production it
  // calls the provider's collection API.
  initiatePayment(args: InitiateArgs): Promise<void>
}

const providers: Record<string, PaymentProvider> = {}

export function registerProvider(p: PaymentProvider): void {
  providers[p.name] = p
}

export function getProvider(name: string): PaymentProvider {
  const p = providers[name]
  if (!p) throw new Error(`Unknown payment provider: ${name}`)
  return p
}

export function listProviders(): string[] {
  return Object.keys(providers)
}
