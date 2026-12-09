-- Migration: Orders RLS Policies — Corte 7
-- JD Power Warehouse
--
-- Security model:
--   - Anon users have NO direct access to orders, order_items, or payment_events.
--   - Orders are created via SECURITY DEFINER RPC (create_order_with_reservation).
--   - Webhook updates via SECURITY DEFINER RPC (confirm_order_payment / expire_order).
--   - Admin users can read all orders and order_items for the admin panel.
--   - payment_events is admin-read-only (written by service role in webhook handler).
--   - inventory_reservations is admin-read-only (managed exclusively by RPC functions).

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------
ALTER TABLE orders                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items              ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events           ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_reservations   ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
-- Admins can read all orders
CREATE POLICY orders_admin_select
  ON orders FOR SELECT
  USING (is_admin());

-- Admins can update status (manual override reserved for super_admin workflows)
CREATE POLICY orders_admin_update
  ON orders FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

-- No INSERT/DELETE via RLS: orders are created by SECURITY DEFINER RPC only.
-- Direct INSERT by any role (including service role via SDK) is acceptable since
-- service role bypasses RLS entirely; this policy blocks authenticated and anon roles.

-- ---------------------------------------------------------------------------
-- order_items
-- ---------------------------------------------------------------------------
CREATE POLICY order_items_admin_select
  ON order_items FOR SELECT
  USING (is_admin());

-- ---------------------------------------------------------------------------
-- payment_events
-- ---------------------------------------------------------------------------
CREATE POLICY payment_events_admin_select
  ON payment_events FOR SELECT
  USING (is_admin());

-- ---------------------------------------------------------------------------
-- inventory_reservations
-- ---------------------------------------------------------------------------
CREATE POLICY inventory_reservations_admin_select
  ON inventory_reservations FOR SELECT
  USING (is_admin());

-- Grant EXECUTE on RPC functions to anon role (needed for checkout via anon Supabase client).
-- Service role already has full access; these grants are for the anon/authenticated path
-- if used in future. Currently, all RPC calls go through service role in API routes.
-- Keeping explicit grants for defense-in-depth.
GRANT EXECUTE ON FUNCTION create_order_with_reservation TO service_role;
GRANT EXECUTE ON FUNCTION confirm_order_payment TO service_role;
GRANT EXECUTE ON FUNCTION expire_order TO service_role;
GRANT EXECUTE ON FUNCTION release_expired_reservations TO service_role;
