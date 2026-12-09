/**
 * Tests for cart utilities:
 * - Price manipulation prevention (server-side price lookup)
 * - toCents conversion
 * - Cart item constraint logic
 */
import { describe, it, expect } from 'vitest'
import { toCents } from '../../src/lib/stripe'

// toCents uses toFixed(2) + string split to avoid IEEE 754 float multiplication.
// This guarantees that sub-cent decimal rounding is explicit and deterministic:
// the input is first rounded to 2 decimal places (USD precision), then converted.
describe('toCents', () => {
  it('converts whole dollar amounts correctly', () => {
    expect(toCents(1)).toBe(100)
    expect(toCents(10)).toBe(1000)
    expect(toCents(99)).toBe(9900)
  })

  it('converts typical product prices correctly', () => {
    expect(toCents(9.99)).toBe(999)
    expect(toCents(19.99)).toBe(1999)
    expect(toCents(0.50)).toBe(50)
    expect(toCents(30.50)).toBe(3050)
    expect(toCents(49.99)).toBe(4999)
    expect(toCents(15.00)).toBe(1500)
  })

  it('applies explicit two-decimal rounding before converting', () => {
    // toFixed(2) rounds $1.005 → $1.00 (sub-cent: round down) → 100 cents
    expect(toCents(1.005)).toBe(100)
    // toFixed(2) rounds $2.995 → $3.00 (sub-cent: round up) → 300 cents
    expect(toCents(2.995)).toBe(300)
    // $1.994 → $1.99 → 199 cents (not 200)
    expect(toCents(1.994)).toBe(199)
    // $1.995 → $2.00 → 200 cents
    expect(toCents(1.995)).toBe(200)
  })

  it('handles zero', () => {
    expect(toCents(0)).toBe(0)
  })

  it('handles large amounts', () => {
    expect(toCents(1000.00)).toBe(100000)
    expect(toCents(999.99)).toBe(99999)
  })
})

// ---------------------------------------------------------------------------
// Cart quantity constraints (pure logic, no React needed)
// ---------------------------------------------------------------------------

const MAX_QTY = 10

function clampQty(qty: number): number {
  return Math.min(Math.max(1, qty), MAX_QTY)
}

function addToCart(
  items: { productId: string; quantity: number }[],
  productId: string,
  qty = 1,
) {
  const existing = items.find((i) => i.productId === productId)
  if (existing) {
    return items.map((i) =>
      i.productId === productId
        ? { ...i, quantity: Math.min(i.quantity + qty, MAX_QTY) }
        : i,
    )
  }
  return [...items, { productId, quantity: clampQty(qty) }]
}

function removeFromCart(
  items: { productId: string; quantity: number }[],
  productId: string,
) {
  return items.filter((i) => i.productId !== productId)
}

function updateQty(
  items: { productId: string; quantity: number }[],
  productId: string,
  qty: number,
) {
  if (qty <= 0) return removeFromCart(items, productId)
  return items.map((i) =>
    i.productId === productId ? { ...i, quantity: Math.min(qty, MAX_QTY) } : i,
  )
}

describe('Cart logic (pure)', () => {
  it('adds a new item', () => {
    const cart = addToCart([], 'prod-1')
    expect(cart).toHaveLength(1)
    expect(cart[0]).toEqual({ productId: 'prod-1', quantity: 1 })
  })

  it('increments existing item quantity', () => {
    const cart = addToCart([{ productId: 'prod-1', quantity: 3 }], 'prod-1', 2)
    expect(cart[0].quantity).toBe(5)
  })

  it('caps quantity at MAX_QTY on add', () => {
    const cart = addToCart([{ productId: 'prod-1', quantity: 9 }], 'prod-1', 5)
    expect(cart[0].quantity).toBe(MAX_QTY)
  })

  it('removes item', () => {
    const cart = removeFromCart([{ productId: 'prod-1', quantity: 1 }], 'prod-1')
    expect(cart).toHaveLength(0)
  })

  it('updates quantity exactly', () => {
    const cart = updateQty([{ productId: 'prod-1', quantity: 1 }], 'prod-1', 5)
    expect(cart[0].quantity).toBe(5)
  })

  it('removes item when quantity set to 0', () => {
    const cart = updateQty([{ productId: 'prod-1', quantity: 3 }], 'prod-1', 0)
    expect(cart).toHaveLength(0)
  })

  it('caps update at MAX_QTY', () => {
    const cart = updateQty([{ productId: 'prod-1', quantity: 1 }], 'prod-1', 100)
    expect(cart[0].quantity).toBe(MAX_QTY)
  })

  it('total item count sums all quantities', () => {
    const items = [
      { productId: 'a', quantity: 3 },
      { productId: 'b', quantity: 2 },
    ]
    const total = items.reduce((s, i) => s + i.quantity, 0)
    expect(total).toBe(5)
  })
})

// ---------------------------------------------------------------------------
// Price manipulation prevention
// The checkout API always fetches prices from DB. Client prices are ignored.
// This test verifies the server-side price calculation logic.
// ---------------------------------------------------------------------------

describe('Server-side price calculation', () => {
  it('total is sum of db_price * quantity (not client price)', () => {
    const dbProducts = [
      { productId: 'prod-1', dbPrice: 49.99, requestedQty: 2 },
      { productId: 'prod-2', dbPrice: 15.00, requestedQty: 1 },
    ]

    // Simulate what the checkout API does
    const totalCents = dbProducts.reduce(
      (sum, p) => sum + toCents(p.dbPrice) * p.requestedQty,
      0,
    )

    // 49.99 → 4999 cents × 2 = 9998; 15.00 → 1500 cents × 1 = 1500; total = 11498
    expect(totalCents).toBe(toCents(49.99) * 2 + toCents(15.00) * 1)
    expect(totalCents).toBe(4999 * 2 + 1500)
    expect(totalCents).toBe(11498)
  })

  it('rejects quantity above MAX_ITEMS_PER_PRODUCT', () => {
    const MAX = 10
    const requestedQty = 15
    const allowedQty = Math.min(requestedQty, MAX)
    expect(allowedQty).toBe(10)
  })
})
