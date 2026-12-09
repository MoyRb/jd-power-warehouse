# Stripe Setup — JD Power Warehouse

## Required Environment Variables

Add these to your `.env.local` for local development and to Vercel for production:

```
# Stripe — Sandbox (test) keys only
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Supabase — required for order persistence
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Optional: override canonical URL for checkout redirect
NEXT_PUBLIC_SITE_URL=https://www.jd-power-warehouse.com
```

**Keys are never committed to the repository. Use `.env.local` locally and Vercel environment variables for production.**

---

## Database Migrations

Apply migrations before testing:

```bash
supabase db push
# or for local dev:
supabase db reset
```

Migrations added in Corte 7:
- `20261202000000_orders_schema.sql` — orders, order_items, payment_events, inventory_reservations, RPC functions
- `20261202000001_orders_rls.sql` — RLS policies for all order tables

---

## Stripe CLI — Local Webhook Testing

Install Stripe CLI: https://docs.stripe.com/stripe-cli

```bash
# Log in
stripe login

# Forward webhooks to local dev server
stripe listen --forward-to localhost:3001/api/stripe/webhook

# The CLI will print your webhook signing secret:
# > Ready! Your webhook signing secret is whsec_xxx (^C to quit)
# Copy this to STRIPE_WEBHOOK_SECRET in .env.local

# Trigger test events
stripe trigger checkout.session.completed
stripe trigger checkout.session.expired
```

---

## Test Cards (Stripe Sandbox)

| Card Number         | Scenario                  |
|---------------------|---------------------------|
| 4242 4242 4242 4242 | Payment succeeds          |
| 4000 0000 0000 0002 | Card declined             |
| 4000 0000 0000 9995 | Insufficient funds        |
| 4000 0027 6000 3184 | 3D Secure authentication  |

Use any future expiry date, any 3-digit CVC, any ZIP.

---

## Running the Full Sandbox Flow

1. Start dev server: `ADMIN_DEV_BYPASS=true npm run dev -- --port 3001`
2. Start Stripe CLI listener (separate terminal)
3. Browse `/shop`, add items to cart
4. Go to `/cart` and click "Proceed to Checkout"
5. Use test card `4242 4242 4242 4242`
6. Verify redirect to `/cart/success`
7. Check webhook in Stripe CLI terminal
8. Check order in `/admin/orders`

---

## Pending Business Decisions (blockers for production)

### Tax Calculation
Stripe Tax is not configured. To enable:
1. Enable Stripe Tax in the Stripe Dashboard
2. Set tax behavior on product data: `tax_behavior: 'exclusive'`
3. Add `automatic_tax: { enabled: true }` to Checkout Session

**Decision required:** Does JD Power Warehouse collect sales tax? In Illinois, nexus rules apply.

### Shipping vs Pickup
Currently configured as **local pickup only** — no shipping address is collected.
If shipping is required:
1. Add `shipping_address_collection: { allowed_countries: ['US'] }` to Checkout Session
2. Add `shipping_options` with rates

**Decision required:** Will the business ship items, or is pickup only?

### Real Payments (go-live)
To activate real payments:
1. Complete Stripe account identity verification
2. Replace `sk_test_` with `sk_live_` and `pk_test_` with `pk_live_` in Vercel env vars
3. Create a new live webhook endpoint in the Stripe Dashboard (not via CLI)
4. Update `STRIPE_WEBHOOK_SECRET` with the live endpoint secret

**Safety guardrail:** The code rejects `sk_live_` keys outside `NODE_ENV=production`.

### Refunds
Manual refunds are not implemented. To issue a refund:
1. Go to the Stripe Dashboard → Payments → find the charge → Refund
2. The order status will be updated via the `charge.refunded` webhook event (not yet handled — add to webhook handler when needed)

---

## Webhook Events Handled

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Confirms order, deducts inventory atomically |
| `checkout.session.expired` | Expires order, releases inventory reservations |
| `payment_intent.payment_failed` | Logged only |

**Security:** Every webhook verifies the Stripe signature using `STRIPE_WEBHOOK_SECRET`.
Events are recorded in `payment_events` with UNIQUE constraint on `stripe_event_id` for idempotency.

---

## Architecture Notes

- **Cart**: Client-side only (localStorage), no server session required
- **Prices**: Always fetched from DB server-side — client-supplied prices are rejected
- **Inventory reservation**: 30-minute hold on checkout session creation; released on expiry
- **Atomic operations**: `create_order_with_reservation`, `confirm_order_payment`, `expire_order` are SECURITY DEFINER RPCs that run as transactions
- **Service role**: Used only in API routes (`/api/checkout`, `/api/stripe/webhook`) — never exposed to the browser
