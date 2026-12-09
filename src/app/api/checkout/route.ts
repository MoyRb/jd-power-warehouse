import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getStripe, toCents } from '@/lib/stripe'
import { getServiceRoleClient } from '@/lib/db/supabase-client'
import { SITE_CONFIG } from '@/lib/site-config'
import { validateCustomerInfo } from '@/lib/checkout-validation'

const CheckoutRequestSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().int().min(1).max(10),
    }),
  ).min(1).max(20),
  customer: z.object({
    name: z.string().min(1).max(100),
    email: z.string().email().max(254),
    phone: z.string().min(1).max(30),
  }),
})

const MAX_ITEMS_PER_PRODUCT = 10

export async function POST(request: NextRequest) {
  // ── Parse + validate request body ──────────────────────────────────────────
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = CheckoutRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request: ' + parsed.error.issues[0]?.message },
      { status: 400 },
    )
  }

  const { items, customer: rawCustomer } = parsed.data

  // ── Deep-validate + normalize customer info ─────────────────────────────
  const customerResult = validateCustomerInfo(rawCustomer)
  if (!customerResult.ok) {
    return NextResponse.json(
      { error: customerResult.errors[0]?.message ?? 'Invalid customer info.' },
      { status: 400 },
    )
  }
  const customer = customerResult.normalized

  // ── Validate Stripe is configured ──────────────────────────────────────────
  let stripe: ReturnType<typeof getStripe>
  try {
    stripe = getStripe()
  } catch (err) {
    console.error('[checkout] Stripe not configured:', err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: 'Checkout is not available. Please contact us via email.' },
      { status: 503 },
    )
  }

  // ── Validate Supabase is configured (HARD FAIL — no phantom payments) ───────
  // Both URL and service role key must be present. Missing either means we
  // cannot persist the order. We refuse to create a Stripe session in that case
  // to prevent payments that have no corresponding DB record.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[checkout] Supabase not fully configured — refusing checkout to prevent phantom payment')
    return NextResponse.json(
      { error: 'Checkout is temporarily unavailable. Please contact us via email.' },
      { status: 503 },
    )
  }

  // ── Fetch product data from DB (never trust client-supplied prices) ─────────
  type LineItem = {
    productId: string
    productName: string
    productSku: string | null
    unitPrice: number      // USD float
    unitPriceCents: number // USD cents integer
    quantity: number
  }

  const lineItems: LineItem[] = []
  const errors: string[] = []

  for (const { productId, quantity } of items) {
    const product = await db.getProduct(productId)

    if (!product) {
      errors.push(`Product ${productId} not found`)
      continue
    }
    if (product.status !== 'published') {
      errors.push(`Product "${product.name}" is not available for purchase`)
      continue
    }

    const stock = product.quantity ?? 0
    if (stock <= 0) {
      errors.push(`Product "${product.name}" is out of stock`)
      continue
    }

    const qty = Math.min(quantity, MAX_ITEMS_PER_PRODUCT, stock)
    const unitPriceCents = toCents(product.price)

    lineItems.push({
      productId: product.id,
      productName: product.name,
      productSku: product.sku ?? null,
      unitPrice: product.price,
      unitPriceCents,
      quantity: qty,
    })
  }

  if (errors.length > 0 && lineItems.length === 0) {
    return NextResponse.json({ error: errors.join('; ') }, { status: 422 })
  }
  if (lineItems.length === 0) {
    return NextResponse.json({ error: 'No valid items to checkout' }, { status: 422 })
  }

  // ── Compute total server-side ───────────────────────────────────────────────
  const amountTotalCents = lineItems.reduce(
    (sum, l) => sum + l.unitPriceCents * l.quantity,
    0,
  )

  // ── Create order + inventory reservation in DB FIRST ───────────────────────
  // Order: DB reservation → Stripe session.
  // If DB fails, we return an error and no Stripe session is ever created.
  // If Stripe fails after DB succeeds, we expire the reservation atomically.
  // This prevents phantom payments (payments with no DB record).
  const supabase = getServiceRoleClient()
  const rpcItems = lineItems.map((l) => ({
    product_id: l.productId,
    product_name: l.productName,
    product_sku: l.productSku,
    unit_price: l.unitPriceCents,
    quantity: l.quantity,
  }))

  // Temporary session placeholder — replaced with real Stripe ID after session creation.
  // We use a stable key so a retry (same items) reuses the same reservation.
  const reservationKey = `pending-${items.map((i) => `${i.productId}:${i.quantity}`).join(',')}`

  const { data: orderId, error: rpcError } = await supabase.rpc('create_order_with_reservation', {
    p_stripe_session_id: reservationKey,
    p_amount_total: amountTotalCents,
    p_currency: 'usd',
    p_customer_email: customer.email,
    p_customer_name: customer.name,
    p_items: rpcItems,
  })

  if (rpcError) {
    const msg = rpcError.message ?? ''
    if (msg.includes('INSUFFICIENT_STOCK')) {
      return NextResponse.json(
        { error: 'Some items are no longer available. Please refresh your cart.' },
        { status: 409 },
      )
    }
    if (msg.includes('PRODUCT_NOT_PUBLISHED')) {
      return NextResponse.json(
        { error: 'Some products are no longer available for purchase.' },
        { status: 422 },
      )
    }
    // Duplicate reservation key (concurrent submit): safe to surface as already-reserved
    if (msg.includes('duplicate key') || msg.includes('unique') || rpcError.code === '23505') {
      return NextResponse.json(
        { error: 'A checkout is already in progress for these items. Please try again in a moment.' },
        { status: 409 },
      )
    }
    console.error('[checkout] create_order_with_reservation error:', msg)
    return NextResponse.json(
      { error: 'Could not reserve items. Please try again.' },
      { status: 500 },
    )
  }

  // ── Create Stripe Checkout Session ─────────────────────────────────────────
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    request.headers.get('origin') ??
    SITE_CONFIG.url

  // Idempotency key scoped to the DB order ID — safe to retry if network fails.
  const idempotencyKey = `checkout-order-${orderId as string}`

  let session: Awaited<ReturnType<typeof stripe.checkout.sessions.create>>
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        currency: 'usd',
        customer_email: customer.email,
        // No shipping address collection — local pickup only
        // No tax calculation — pending business decision (see STRIPE_SETUP.md)
        line_items: lineItems.map((l) => ({
          price_data: {
            currency: 'usd',
            product_data: {
              name: l.productName,
              ...(l.productSku && { metadata: { sku: l.productSku } }),
            },
            unit_amount: l.unitPriceCents,
          },
          quantity: l.quantity,
        })),
        success_url: `${origin}/cart/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/cart`,
        metadata: {
          source: 'jdpw_checkout',
          order_id: orderId as string,
        },
      },
      { idempotencyKey },
    )
  } catch (err) {
    // Stripe session creation failed — release the inventory reservation so the
    // items are not locked indefinitely.
    console.error('[checkout] Stripe session creation failed:', err instanceof Error ? err.message : err)
    try {
      await supabase.rpc('expire_order', { p_stripe_session_id: reservationKey })
    } catch (expireErr) {
      console.error('[checkout] Failed to release reservation after Stripe error:', expireErr)
    }
    return NextResponse.json(
      { error: 'Payment provider unavailable. Please try again.' },
      { status: 502 },
    )
  }

  // ── Update order record with the real Stripe session ID + phone ───────────
  // The order was created with a placeholder key; now we have the real session ID.
  // We also store phone here (not in the RPC) to avoid changing the RPC signature.
  const { error: updateError } = await supabase
    .from('orders')
    .update({ stripe_session_id: session.id, customer_phone: customer.phone })
    .eq('stripe_session_id', reservationKey)

  if (updateError) {
    // Could not link the Stripe session to the order — expire both to stay consistent.
    console.error('[checkout] Failed to update stripe_session_id:', updateError.message)
    await Promise.allSettled([
      stripe.checkout.sessions.expire(session.id),
      supabase.rpc('expire_order', { p_stripe_session_id: reservationKey }),
    ])
    return NextResponse.json(
      { error: 'Order creation failed. Please try again.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ url: session.url })
}
