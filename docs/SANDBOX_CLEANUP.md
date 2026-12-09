# Sandbox Data Cleanup — Procedure and Inventory

> **STATUS: Procedure prepared. NOT executed.**
> Requires explicit authorization + Supabase backup before running any DELETE.

---

## What must NOT be deleted

| Object | Reason |
|--------|--------|
| `admin_users` rows | Business owner login credentials |
| Real categories | Used in live product listings |
| `store_settings` rows | Site configuration (threshold, etc.) |
| SQL functions / RPC | `create_order_with_reservation`, `expire_order`, `confirm_order_paid`, etc. |
| All migrations | Schema history — never drop |
| RLS policies | Security layer — never drop |
| Real/commercial products | Products added for live sale (verify name before deleting) |

---

## Test records to remove (by table, in FK order)

### 1. `order_items` — preview only

Delete items whose `order_id` FK points to a sandbox order:

```sql
-- PREVIEW — do not execute without authorization
SELECT oi.id, oi.order_id, oi.product_name, oi.quantity, oi.amount
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.stripe_session_id LIKE 'cs_test_%'
   OR o.stripe_session_id LIKE 'pending-%';
```

### 2. `orders` — Stripe Test Mode sessions

Sandbox orders have `stripe_session_id` starting with `cs_test_` (Stripe Test Mode)
or `pending-` (checkout reservations that never completed):

```sql
-- PREVIEW — do not execute without authorization
SELECT id, stripe_session_id, status, amount_total, customer_name, customer_email, created_at
FROM orders
WHERE stripe_session_id LIKE 'cs_test_%'
   OR stripe_session_id LIKE 'pending-%'
ORDER BY created_at DESC;
```

### 3. `inventory_movements` — movements from test orders

```sql
-- PREVIEW — do not execute without authorization
-- Review individually; some movements may be real restocks
SELECT im.id, im.product_id, im.delta, im.reason, im.created_at
FROM inventory_movements im
WHERE im.reason LIKE '%test%'
   OR im.created_at > '2026-12-01'
ORDER BY im.created_at DESC;
```

### 4. `products` — test/mock products only

Products created during development (names like "Product test1", "Mock Product", etc.):

```sql
-- PREVIEW — do not execute without authorization
SELECT id, name, sku, status, created_at
FROM products
WHERE name ILIKE '%test%'
   OR name ILIKE '%mock%'
   OR name ILIKE '%sample%'
ORDER BY created_at DESC;
```

> Prefer `UPDATE products SET status = 'archived'` over `DELETE` for products —
> archived products keep referential integrity with existing order_items.

### 5. `quote_lines` + `quotes` — B2B test data

```sql
-- PREVIEW — do not execute without authorization
SELECT q.id, q.quote_ref, q.anon_name, q.anon_email, q.status, q.created_at
FROM quotes q
WHERE q.anon_name ILIKE '%test%'
   OR q.anon_email ILIKE '%test%'
   OR q.anon_email ILIKE '%example%';
```

---

## Cleanup execution procedure (when authorized)

1. **Backup first:** Supabase Dashboard → Settings → Database → Backups → Create snapshot.
2. **Review scope:** Run each SELECT query above in Supabase SQL Editor. Share row counts with the business owner.
3. **Get explicit written approval** (Slack/email) before running any DELETE.
4. **Execute in FK order** to respect referential integrity:
   1. `DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE ...)`
   2. `DELETE FROM orders WHERE stripe_session_id LIKE 'cs_test_%' OR stripe_session_id LIKE 'pending-%'`
   3. `DELETE FROM inventory_movements WHERE ...` (reviewed individually)
   4. `DELETE FROM quote_lines WHERE quote_id IN (SELECT id FROM quotes WHERE ...)`
   5. `DELETE FROM quotes WHERE ...`
   6. `UPDATE products SET status = 'archived' WHERE ...` (or DELETE after confirming no order_items FK)
5. Verify inventory quantities are still consistent after deletions.
6. Update this document: change STATUS above to "Executed on YYYY-MM-DD" and record counts.

---

## Known sandbox records (as of 2026-12-09)

| Table | Record | Notes |
|-------|--------|-------|
| `orders` | `9614aa5d-2130-4008-9a18-ad099ac2a348` | $30.50 USD, status: paid, Stripe Test Mode |
| `order_items` | 1 item for the order above | "Product test1" x1 |
| `products` | "Product test1" (name approximate) | Used in sandbox payment test |
| `quotes` | Seeded by MockAdapter.seedB2B() | 2 test customers, 3 test quotes |

---

## Privacy note

Sandbox orders may contain real email addresses entered during testing.
Treat `customer_email`, `customer_name`, and `customer_phone` as PII.
Do not share these values publicly. Delete them promptly after test completion.
