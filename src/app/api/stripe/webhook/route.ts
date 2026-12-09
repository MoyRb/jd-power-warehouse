import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type Stripe from 'stripe'
import { getStripe, getWebhookSecret } from '@/lib/stripe'
import { getServiceRoleClient } from '@/lib/db/supabase-client'

// Next.js App Router — raw body needed for Stripe signature verification.
// Do NOT parse body as JSON here; read as text and pass to constructEvent.
// Note: runtime = 'nodejs' is incompatible with cacheComponents: true (Turbopack).
// request.text() and stripe.webhooks.constructEvent work in the default runtime.

export async function POST(request: NextRequest) {
  // ── Read raw body ───────────────────────────────────────────────────────────
  const rawBody = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  // ── Verify signature ────────────────────────────────────────────────────────
  let event: Stripe.Event
  try {
    const stripe = getStripe()
    const webhookSecret = getWebhookSecret()
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    console.warn('[webhook] Signature verification failed:', msg)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // ── Idempotency check via payment_events table ──────────────────────────────
  const supabase = getServiceRoleClient()

  const { data: existing } = await supabase
    .from('payment_events')
    .select('id')
    .eq('stripe_event_id', event.id)
    .maybeSingle()

  if (existing) {
    // Already processed — return 200 to prevent Stripe retries
    return NextResponse.json({ received: true, duplicate: true })
  }

  // ── Handle supported event types ────────────────────────────────────────────
  const orderId: string | null = null
  let handlerError: string | null = null

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleSessionCompleted(supabase, session)
        break
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleSessionExpired(supabase, session)
        break
      }

      case 'payment_intent.payment_failed': {
        // Log but no order state change — the checkout session expired event handles cleanup
        const pi = event.data.object as Stripe.PaymentIntent
        console.warn('[webhook] Payment failed for intent:', pi.id)
        break
      }

      default:
        // Unsupported event — log and return 200 (Stripe expects 2xx for all events)
        break
    }
  } catch (err) {
    handlerError = err instanceof Error ? err.message : 'Unknown handler error'
    console.error('[webhook] Handler error for', event.type, ':', handlerError)
    // We still record the event (without order_id) and return 200 to prevent retries
    // for unrecoverable errors. For transient errors, return 500 to trigger retries.
    if (handlerError.includes('TRANSIENT')) {
      return NextResponse.json({ error: 'Transient error' }, { status: 500 })
    }
  }

  // ── Record event (idempotency log) ──────────────────────────────────────────
  const { error: insertError } = await supabase.from('payment_events').insert({
    stripe_event_id: event.id,
    event_type: event.type,
    order_id: orderId,
    payload: event as unknown as Record<string, unknown>,
  })

  if (insertError) {
    if (insertError.code?.includes('23505')) {
      // Race condition: another concurrent request already inserted this event.
      // The handler is idempotent, so this is safe to ignore.
    } else {
      // Genuine DB error: we successfully ran the handler but could not record the event.
      // Return 500 so Stripe retries delivery. The retry is safe because:
      //   - confirm_order_payment / expire_order are idempotent (WHERE status = 'pending_payment')
      //   - On retry, the event record INSERT will either succeed or hit the unique constraint
      console.error('[webhook] Failed to record payment event — Stripe will retry:', insertError.message)
      return NextResponse.json(
        { error: 'Event handler succeeded but persistence failed — retrying is safe' },
        { status: 500 },
      )
    }
  }

  return NextResponse.json({ received: true })
}

// ---------------------------------------------------------------------------

async function handleSessionCompleted(
  supabase: ReturnType<typeof getServiceRoleClient>,
  session: Stripe.Checkout.Session,
) {
  // Validate required fields
  if (!session.id) {
    throw new Error('Missing session.id')
  }
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    console.warn('[webhook] Session completed but payment_status is:', session.payment_status)
    // Don't confirm order for unpaid sessions
    return
  }

  const { error } = await supabase.rpc('confirm_order_payment', {
    p_stripe_session_id: session.id,
    p_stripe_payment_intent: session.payment_intent ?? null,
    p_payment_status: session.payment_status,
  })

  if (error) {
    console.error('[webhook] confirm_order_payment failed:', error.message)
    throw new Error(error.message)
  }
}

async function handleSessionExpired(
  supabase: ReturnType<typeof getServiceRoleClient>,
  session: Stripe.Checkout.Session,
) {
  if (!session.id) return

  const { error } = await supabase.rpc('expire_order', {
    p_stripe_session_id: session.id,
  })

  if (error) {
    console.error('[webhook] expire_order failed:', error.message)
    throw new Error(error.message)
  }
}
