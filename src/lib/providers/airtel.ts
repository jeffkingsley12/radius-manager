import { createHmac } from 'node:crypto'
import type { InitiateArgs, PaymentEvent, PaymentProvider } from './index'

// Airtel Money provider.
//
// Real Airtel Collections API:
//  - Initiate: POST /merchant/v1/payments/ with Client-Id + Secret headers
//    to get a token, then POST the payment request.
//  - Webhook: POST to your callback URL with a `signature` header (HMAC of
//    the body with a key from your Airtel merchant dashboard) and a body
//    like { transaction_id, status, amount, currency, customer: { msisdn } }.
//
// As with MTN, production verification should re-fetch the transaction from
// Airtel's status API rather than trusting the webhook body. Sandbox here
// uses the same shared-secret HMAC pattern as MTN for consistency.

const SHARED_SECRET = process.env.WEBHOOK_SECRET ?? 'dev-webhook-shared-secret'

interface AirtelCallbackBody {
  transaction_id?: string
  reference?: string
  amount?: string
  currency?: string
  status?: 'SUCCESSFUL' | 'FAILED' | 'PENDING'
  customer?: { msisdn: string }
}

export const airtelProvider: PaymentProvider = {
  name: 'airtel',

  verifyWebhook(headers: Headers, rawBody: string): PaymentEvent {
    const sig = headers.get('signature') ?? ''
    const expected = createHmac('sha256', SHARED_SECRET)
      .update(rawBody)
      .digest('hex')

    if (sig !== expected) {
      throw new Error('Airtel webhook signature verification failed')
    }

    const body = JSON.parse(rawBody) as AirtelCallbackBody
    const transactionId = body.transaction_id ?? body.reference ?? ''
    const phone = body.customer?.msisdn ?? ''

    if (!transactionId || !phone) {
      throw new Error('Airtel webhook missing required fields')
    }

    return {
      transactionId: `airtel-${transactionId}`,
      phone,
      amountUgx: body.amount ? parseInt(body.amount, 10) : 0,
      status: body.status ?? 'PENDING',
      raw: body,
    }
  },

  async initiatePayment(args: InitiateArgs): Promise<void> {
    console.log('[Airtel] STK push (sandbox):', {
      phone: args.phone,
      amount: args.amountUgx,
      reference: args.transactionId,
      tenant: args.tenantSlug,
    })
  },
}
