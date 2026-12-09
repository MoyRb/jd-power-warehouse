-- Migration: Add customer_phone to orders — Corte 7 Customer Info
-- JD Power Warehouse
-- Safe to re-run: uses IF NOT EXISTS.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_phone TEXT;

-- Index for admin search by phone (future feature)
CREATE INDEX IF NOT EXISTS orders_customer_phone_idx
  ON orders (customer_phone)
  WHERE customer_phone IS NOT NULL;
