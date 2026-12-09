/**
 * reconcile-payment.mjs — Safe payment reconciliation script
 *
 * USE CASE: A Stripe payment was processed but no order exists in the DB
 * (typically because SUPABASE_SERVICE_ROLE_KEY was missing at checkout time).
 *
 * SAFETY GUARANTEES:
 * 1. Verifies payment directly with Stripe API (never trusts local data)
 * 2. Checks DB for existing order before creating (prevents duplicates)
 * 3. Uses atomic RPCs (create_order_with_reservation → confirm_order_payment)
 * 4. All RPCs are idempotent — safe to run multiple times
 * 5. Defaults to DRY RUN — requires --confirm flag to execute
 *
 * USAGE:
 *   node scripts/reconcile-payment.mjs --session cs_test_xxx
 *   node scripts/reconcile-payment.mjs --session cs_test_xxx --confirm
 *
 * REQUIREMENTS:
 *   - STRIPE_SECRET_KEY in .env.local
 *   - NEXT_PUBLIC_SUPABASE_URL in .env.local
 *   - SUPABASE_SERVICE_ROLE_KEY in .env.local
 */

import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// ── Load env ────────────────────────────────────────────────────────────────

const envPath = resolve(process.cwd(), '.env.local')
let env = {}
try {
  env = Object.fromEntries(
    readFileSync(envPath, 'utf8')
      .split('\n')
      .filter(l => l.includes('=') && !l.startsWith('#'))
      .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] })
  )
} catch {
  console.error('Could not read .env.local')
  process.exit(1)
}

// ── Parse args ──────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
const sessionIdArg = args[args.indexOf('--session') + 1]
const dryRun = !args.includes('--confirm')

if (!sessionIdArg || sessionIdArg.startsWith('--')) {
  console.error('Usage: node scripts/reconcile-payment.mjs --session <stripe_session_id> [--confirm]')
  process.exit(1)
}

const SESSION_ID = sessionIdArg

// ── Validate env ────────────────────────────────────────────────────────────

if (!env.STRIPE_SECRET_KEY) { console.error('Missing STRIPE_SECRET_KEY in .env.local'); process.exit(1) }
if (!env.NEXT_PUBLIC_SUPABASE_URL) { console.error('Missing NEXT_PUBLIC_SUPABASE_URL in .env.local'); process.exit(1) }
if (!env.SUPABASE_SERVICE_ROLE_KEY) { console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'); process.exit(1) }

const stripe = new Stripe(env.STRIPE_SECRET_KEY, { apiVersion: '2026-11-18.endive' })
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
})

// ── Helper ──────────────────────────────────────────────────────────────────

function toCents(dollars) {
  const [whole, frac = '00'] = Number(dollars).toFixed(2).split('.')
  return parseInt(whole, 10) * 100 + parseInt(frac, 10)
}

console.log('\n=== JD Power Warehouse — Payment Reconciliation ===')
console.log('Session ID :', SESSION_ID)
console.log('Mode       :', dryRun ? 'DRY RUN (use --confirm to execute)' : 'EXECUTE')
console.log('')

// ── Step 1: Fetch Stripe session ─────────────────────────────────────────────

console.log('Step 1: Fetching Stripe session...')
let session
try {
  session = await stripe.checkout.sessions.retrieve(SESSION_ID, {
    expand: ['line_items']
  })
} catch (err) {
  console.error('  FAILED: Could not fetch session from Stripe:', err.message)
  process.exit(1)
}

console.log('  status           :', session.status)
console.log('  payment_status   :', session.payment_status)
console.log('  currency         :', session.currency)
console.log('  amount_total     :', session.amount_total, `($${(session.amount_total / 100).toFixed(2)})`)
console.log('  customer_email   :', session.customer_email ?? '(none)')

// ── Step 2: Verify payment is confirmed ──────────────────────────────────────

if (session.payment_status !== 'paid') {
  console.error(`\n  ABORT: payment_status is '${session.payment_status}', not 'paid'. Cannot reconcile.`)
  process.exit(1)
}

if (session.currency !== 'usd') {
  console.error(`\n  ABORT: currency is '${session.currency}', expected 'usd'.`)
  process.exit(1)
}

console.log('\n  Stripe payment verified: PAID ✓')

// ── Step 3: Check if order already exists in DB ───────────────────────────────

console.log('\nStep 2: Checking DB for existing order...')
const { data: existingOrder, error: lookupErr } = await supabase
  .from('orders')
  .select('id, status, amount_total, stripe_session_id')
  .eq('stripe_session_id', SESSION_ID)
  .maybeSingle()

if (lookupErr) {
  console.error('  DB lookup error:', lookupErr.message)
  process.exit(1)
}

if (existingOrder) {
  console.log('  Order ALREADY EXISTS in DB:')
  console.log('    id     :', existingOrder.id)
  console.log('    status :', existingOrder.status)
  console.log('    amount :', existingOrder.amount_total, `($${(existingOrder.amount_total / 100).toFixed(2)})`)

  if (existingOrder.status === 'paid') {
    console.log('\n  Order is already paid. No action needed.')
    process.exit(0)
  }

  if (existingOrder.status === 'pending_payment') {
    console.log('\n  Order exists but is pending — will confirm payment.')
    // Fall through to Step 4 (confirm only, skip create)
    await confirmExistingOrder(existingOrder.id, session, dryRun)
    process.exit(0)
  }

  console.error(`\n  ABORT: Order exists with status '${existingOrder.status}'. Manual review required.`)
  process.exit(1)
}

console.log('  No existing order found — will create + confirm.')

// ── Step 4: Extract line items from Stripe session ───────────────────────────

console.log('\nStep 3: Extracting line items from Stripe...')

const lineItems = session.line_items?.data ?? []
if (!lineItems.length) {
  console.error('  ABORT: No line items found in Stripe session.')
  process.exit(1)
}

lineItems.forEach((li, i) => {
  console.log(`  Item ${i + 1}: ${li.description} × ${li.quantity} @ $${(li.amount_total / 100 / li.quantity).toFixed(2)} = $${(li.amount_total / 100).toFixed(2)}`)
})

// Map line items to DB format using product lookup
console.log('\nStep 4: Matching line items to DB products...')

const rpcItems = []
for (const li of lineItems) {
  // Stripe stores product name as description on line_items
  const productName = li.description ?? 'Unknown product'

  // Try to find the product by name and price
  const unitPriceCents = Math.round(li.amount_total / li.quantity)
  const { data: products } = await supabase
    .from('products')
    .select('id, name, sku, price')
    .eq('name', productName)

  if (!products?.length) {
    console.error(`  WARN: Product '${productName}' not found in DB by name. Will use null product_id.`)
    rpcItems.push({
      product_id: null,
      product_name: productName,
      product_sku: null,
      unit_price: unitPriceCents,
      quantity: li.quantity,
    })
    continue
  }

  // Find best match by price
  const match = products.find(p => toCents(p.price) === unitPriceCents) ?? products[0]
  console.log(`  Matched: '${productName}' → product id=${match.id.slice(0, 8)}`)

  rpcItems.push({
    product_id: match.id,
    product_name: productName,
    product_sku: match.sku ?? null,
    unit_price: unitPriceCents,
    quantity: li.quantity,
  })
}

// ── Step 5: Dry run summary ───────────────────────────────────────────────────

console.log('\n=== Reconciliation plan ===')
console.log('Action: CREATE order then CONFIRM payment')
console.log('stripe_session_id:', SESSION_ID)
console.log('amount_total_cents:', session.amount_total)
console.log('items:')
rpcItems.forEach(i => console.log(`  - ${i.product_name} × ${i.quantity} @ ${i.unit_price}¢ (product_id: ${i.product_id?.slice(0, 8) ?? 'null'})`))

if (dryRun) {
  console.log('\n[DRY RUN] No changes made. Run with --confirm to execute.')
  process.exit(0)
}

// ── Step 6: Execute (--confirm mode only) ────────────────────────────────────

console.log('\nExecuting...')

// 6a. Create order + reservation
const { data: newOrderId, error: createErr } = await supabase.rpc('create_order_with_reservation', {
  p_stripe_session_id: SESSION_ID,
  p_amount_total: session.amount_total,
  p_currency: session.currency,
  p_customer_email: session.customer_email ?? null,
  p_customer_name: null,
  p_items: rpcItems.filter(i => i.product_id !== null),
})

if (createErr) {
  if (createErr.message?.includes('duplicate key') || createErr.code === '23505') {
    console.log('  Order already exists (concurrent reconciliation). Continuing to confirm...')
  } else {
    console.error('  FAILED to create order:', createErr.message)
    process.exit(1)
  }
}

console.log('  Order created:', newOrderId ?? '(already existed)')

// 6b. Confirm payment
await confirmExistingOrder(null, session, false, SESSION_ID)

// ── Helper: confirm existing order ──────────────────────────────────────────

async function confirmExistingOrder(orderId, session, isDryRun, stripeSessionId = SESSION_ID) {
  if (isDryRun) {
    console.log('[DRY RUN] Would call confirm_order_payment for session:', stripeSessionId)
    return
  }

  const { error: confirmErr } = await supabase.rpc('confirm_order_payment', {
    p_stripe_session_id: stripeSessionId,
    p_stripe_payment_intent: typeof session.payment_intent === 'string' ? session.payment_intent : null,
    p_payment_status: session.payment_status,
  })

  if (confirmErr) {
    console.error('  FAILED to confirm order:', confirmErr.message)
    process.exit(1)
  }

  // Record payment event (idempotent via UNIQUE stripe_event_id)
  const eventId = `manual_reconcile_${stripeSessionId}`
  await supabase.from('payment_events').insert({
    stripe_event_id: eventId,
    event_type: 'checkout.session.completed',
    order_id: orderId,
    payload: { reconciled: true, session_id: stripeSessionId, reconciled_at: new Date().toISOString() },
  }).then(({ error }) => {
    if (error && !error.code?.includes('23505')) {
      console.warn('  Could not record payment event (non-critical):', error.message)
    }
  })

  console.log('\n=== Reconciliation complete ===')

  // Verify final state
  const { data: finalOrder } = await supabase
    .from('orders')
    .select('id, status, payment_status, amount_total')
    .eq('stripe_session_id', stripeSessionId)
    .maybeSingle()

  if (finalOrder) {
    console.log('Final order state:')
    console.log('  id             :', finalOrder.id)
    console.log('  status         :', finalOrder.status)
    console.log('  payment_status :', finalOrder.payment_status)
    console.log('  amount_total   :', finalOrder.amount_total, `($${(finalOrder.amount_total / 100).toFixed(2)})`)
  }
}
