import { createHmac } from 'node:crypto'
import type { InitiateArgs, PaymentEvent, PaymentProvider } from './index'

// MTN MoMo Collections provider.
//
// Real MTN Collection API:
//  - Initiate: POST /collection/v1_0/requesttopay with API-Key header +
//    Bearer token (from /collection/token/). Body has amount, currency,
//    externalId, payer.partyId, payeeNote.
//  - Webhook: POST to your callback URL with X-Reference-Id header and a
//    body containing { amount, currency, externalId, status, payer }.
//    Verification: re-request the transaction status from
//    /collection/v1_0/requesttopay/{referenceId} using the API key — do NOT
//    trust the webhook body alone. (Provider docs explicitly warn about this.)
//
// In the sandbox we verify via a shared-secret HMAC header so the demo can
// exercise the idempotent minting path without real MTN credentials.

const SHARED_SECRET = process.env.WEBHOOK_SECRET ?? 'dev-webhook-shared-secret'

interface MtnCallbackBody {
  transactionId?: string
  referenceId?: string
  externalId?: string
  amount?: string
  currency?: string
  status?: 'SUCCESSFUL' | 'FAILED' | 'PENDING'
  payer?: { partyIdType: string; partyId: string }
  financialTransactionId?: string
}

export const mtnProvider: PaymentProvider = {
  name: 'mtn',

  verifyWebhook(headers: Headers, rawBody: string): PaymentEvent {
    // Sandbox verification: HMAC-SHA256 of the raw body with the shared
    // secret, sent in the X-Mtn-Signature header as hex.
    // Production: re-fetch transaction status from MTN's API instead.
    const sig = headers.get('x-mtn-signature') ?? ''
    const expected = createHmac('sha256', SHARED_SECRET)
      .update(rawBody)
      .digest('hex')

    if (sig !== expected) {
      throw new Error('MTN webhook signature verification failed')
    }

    const body = JSON.parse(rawBody) as MtnCallbackBody
    const transactionId =
      body.financialTransactionId ?? body.referenceId ?? body.externalId ?? ''
    const phone = body.payer?.partyId ?? ''

    if (!transactionId || !phone) {
      throw new Error('MTN webhook missing required fields')
    }

    return {
      transactionId: `mtn-${transactionId}`,
      phone,
      amountUgx: body.amount ? parseInt(body.amount, 10) : 0,
      status: body.status ?? 'PENDING',
      raw: body,
    }
  },

  async initiatePayment(args: InitiateArgs): Promise<void> {
    // Sandbox: log. Production: POST to MTN collection API.
    console.log('[MTN] STK push (sandbox):', {
      phone: args.phone,
      amount: args.amountUgx,
      externalId: args.transactionId,
      tenant: args.tenantSlug,
    })
  },
}
