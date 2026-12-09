-- Migration: Orders + Stripe Checkout — Corte 7
-- JD Power Warehouse
-- Safe to re-run: uses IF NOT EXISTS where applicable.

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_session_id     TEXT NOT NULL UNIQUE,
  stripe_payment_intent TEXT UNIQUE,
  status                TEXT NOT NULL DEFAULT 'pending_payment'
                          CHECK (status IN (
                            'pending_payment', 'paid', 'canceled',
                            'expired', 'payment_failed', 'refunded'
                          )),
  payment_status        TEXT NOT NULL DEFAULT 'unpaid'
                          CHECK (payment_status IN ('unpaid', 'paid', 'no_payment_required')),
  amount_total          INTEGER NOT NULL CHECK (amount_total >= 0),  -- USD cents
  currency              TEXT NOT NULL DEFAULT 'usd',
  customer_email        TEXT,
  customer_name         TEXT,
  metadata              JSONB NOT NULL DEFAULT '{}',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------------
-- order_items — snapshot of product at time of order
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id   UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_sku  TEXT,
  unit_price   INTEGER NOT NULL CHECK (unit_price >= 0),  -- USD cents
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  amount       INTEGER NOT NULL CHECK (amount >= 0),       -- unit_price * quantity
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- payment_events — idempotent webhook log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id  TEXT NOT NULL UNIQUE,                   -- prevents duplicate processing
  event_type       TEXT NOT NULL,
  order_id         UUID REFERENCES orders(id) ON DELETE SET NULL,
  payload          JSONB NOT NULL,
  processed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- inventory_reservations — prevents overselling during checkout
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_reservations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  order_id    UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  status      TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'confirmed', 'released')),
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS inventory_reservations_product_active
  ON inventory_reservations (product_id, status, expires_at)
  WHERE status = 'active';

-- ---------------------------------------------------------------------------
-- RPC: create_order_with_reservation
-- Atomically:
--   1. Verify each product is published.
--   2. Check available stock (inventory - active reservations).
--   3. Insert order + order_items + inventory_reservations.
-- Raises:
--   PRODUCT_NOT_FOUND:<id>
--   PRODUCT_NOT_PUBLISHED:<id>
--   INSUFFICIENT_STOCK:<id>
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_order_with_reservation(
  p_stripe_session_id TEXT,
  p_amount_total      INTEGER,
  p_currency          TEXT,
  p_customer_email    TEXT,
  p_customer_name     TEXT,
  p_items             JSONB  -- [{product_id, product_name, product_sku, unit_price, quantity}]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id    UUID;
  v_item        JSONB;
  v_product_id  UUID;
  v_quantity    INTEGER;
  v_unit_price  INTEGER;
  v_available   INTEGER;
  v_prod_status TEXT;
BEGIN
  -- Create order first (stripe_session_id is UNIQUE — duplicate calls fail safely)
  INSERT INTO orders (
    stripe_session_id, amount_total, currency,
    customer_email, customer_name,
    status, payment_status
  )
  VALUES (
    p_stripe_session_id, p_amount_total, p_currency,
    p_customer_email, p_customer_name,
    'pending_payment', 'unpaid'
  )
  RETURNING id INTO v_order_id;

  -- Process each line item
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_quantity   := (v_item->>'quantity')::INTEGER;
    v_unit_price := (v_item->>'unit_price')::INTEGER;

    -- Verify product exists and is published
    SELECT status INTO v_prod_status
    FROM products
    WHERE id = v_product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUCT_NOT_FOUND:%', v_product_id;
    END IF;

    IF v_prod_status <> 'published' THEN
      RAISE EXCEPTION 'PRODUCT_NOT_PUBLISHED:%', v_product_id;
    END IF;

    -- Calculate available quantity (inventory minus active, unexpired reservations)
    SELECT COALESCE(inv.quantity, 0)
           - COALESCE((
               SELECT SUM(r.quantity)
               FROM inventory_reservations r
               WHERE r.product_id = v_product_id
                 AND r.status = 'active'
                 AND r.expires_at > NOW()
             ), 0)
    INTO v_available
    FROM inventory inv
    WHERE inv.product_id = v_product_id;

    IF v_available IS NULL THEN
      v_available := 0;
    END IF;

    IF v_available < v_quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product_id;
    END IF;

    -- Insert order item (price snapshot)
    INSERT INTO order_items (
      order_id, product_id, product_name, product_sku,
      unit_price, quantity, amount
    )
    VALUES (
      v_order_id,
      v_product_id,
      v_item->>'product_name',
      v_item->>'product_sku',
      v_unit_price,
      v_quantity,
      v_unit_price * v_quantity
    );

    -- Reserve inventory
    INSERT INTO inventory_reservations (
      product_id, order_id, quantity, status, expires_at
    )
    VALUES (
      v_product_id, v_order_id, v_quantity, 'active',
      NOW() + INTERVAL '30 minutes'
    );
  END LOOP;

  RETURN v_order_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: confirm_order_payment
-- Called by webhook on checkout.session.completed.
-- Idempotent: second call is a no-op because UPDATE WHERE status='pending_payment'.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION confirm_order_payment(
  p_stripe_session_id      TEXT,
  p_stripe_payment_intent  TEXT,
  p_payment_status         TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id UUID;
  v_updated  BOOLEAN := FALSE;
BEGIN
  SELECT id INTO v_order_id
  FROM orders
  WHERE stripe_session_id = p_stripe_session_id;

  IF v_order_id IS NULL THEN RETURN; END IF;

  -- Only process if still pending (idempotent guard)
  UPDATE orders
  SET status               = 'paid',
      payment_status       = p_payment_status,
      stripe_payment_intent = p_stripe_payment_intent,
      updated_at           = NOW()
  WHERE id = v_order_id
    AND status = 'pending_payment';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF NOT v_updated THEN RETURN; END IF;  -- already confirmed

  -- Confirm reservations
  UPDATE inventory_reservations
  SET status = 'confirmed'
  WHERE order_id = v_order_id
    AND status = 'active';

  -- Permanently deduct inventory
  UPDATE inventory i
  SET quantity   = i.quantity - oi.quantity,
      updated_at = NOW()
  FROM order_items oi
  WHERE oi.order_id = v_order_id
    AND i.product_id = oi.product_id;

  -- Ensure no negative stock (data integrity guard)
  UPDATE inventory
  SET quantity = 0
  WHERE quantity < 0;

  -- Log inventory movements
  INSERT INTO inventory_movements (product_id, delta, reason)
  SELECT product_id, -quantity, 'order_paid:' || v_order_id::TEXT
  FROM order_items
  WHERE order_id = v_order_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: expire_order
-- Called by webhook on checkout.session.expired.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION expire_order(p_stripe_session_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id UUID;
BEGIN
  SELECT id INTO v_order_id
  FROM orders
  WHERE stripe_session_id = p_stripe_session_id;

  IF v_order_id IS NULL THEN RETURN; END IF;

  UPDATE orders
  SET status     = 'expired',
      updated_at = NOW()
  WHERE id = v_order_id
    AND status = 'pending_payment';

  -- Release reservations
  UPDATE inventory_reservations
  SET status = 'released'
  WHERE order_id = v_order_id
    AND status = 'active';
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: release_expired_reservations
-- Maintenance: releases reservations past their expires_at.
-- Can be called from a cron job.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION release_expired_reservations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  WITH released AS (
    UPDATE inventory_reservations
    SET status = 'released'
    WHERE status = 'active'
      AND expires_at <= NOW()
    RETURNING order_id
  )
  UPDATE orders
  SET status     = 'expired',
      updated_at = NOW()
  WHERE id IN (SELECT order_id FROM released)
    AND status = 'pending_payment';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
