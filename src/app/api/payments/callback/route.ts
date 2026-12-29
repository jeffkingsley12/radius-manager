import { NextRequest, NextResponse } from 'next/server'
import { getProvider } from '@/lib/providers'
import { processPaymentCallback } from '@/lib/payment'
import '@/lib/providers/all'

// POST /api/payments/callback?tenant=<slug>&provider=<mtn|airtel>
//
// The trust boundary. Provider authenticity is verified by the provider's
// verifyWebhook (signature check in sandbox; production should re-fetch the
// transaction status from the provider's API). Everything downstream is
// idempotent: duplicate deliveries return 200 with the existing voucher.
export async function POST(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('tenant')
  const providerName = req.nextUrl.searchParams.get('provider')

  if (!slug || !providerName) {
    return NextResponse.json(
      { error: 'Missing ?tenant= and ?provider=' },
      { status: 400 },
    )
  }

  let provider
  try {
    provider = getProvider(providerName)
  } catch {
    return NextResponse.json({ error: 'Unknown provider' }, { status: 400 })
  }

  const rawBody = await req.text()

  let event
  try {
    event = provider.verifyWebhook(req.headers, rawBody)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Verification failed' },
      { status: 401 },
    )
  }

  try {
    const result = await processPaymentCallback(slug, providerName, event)
    // 200 either way — fresh mint or already-processed. This is what tells
    // the provider to stop retrying.
    return NextResponse.json({
      status: 'ok',
      transactionId: event.transactionId,
      voucher: result.voucher,
      password: result.password || undefined,
      alreadyProcessed: result.alreadyExisted,
    })
  } catch (err) {
    console.error('[callback] processing failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Processing failed' },
      { status: 500 },
    )
  }
}
