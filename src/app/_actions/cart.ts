'use server'

import { db } from '@/lib/db'
import type { CartLine } from '@/lib/db/types'

const MAX_QTY_PER_ITEM = 10

/**
 * Fetches enriched product data for cart items.
 * Never trusts prices from the client — all prices come from the DB.
 */
export async function getCartLines(
  cartItems: { productId: string; quantity: number }[],
): Promise<CartLine[]> {
  if (cartItems.length === 0) return []

  const lines: CartLine[] = []

  for (const { productId, quantity } of cartItems) {
    const product = await db.getProduct(productId)

    if (!product) continue  // product removed — skip silently

    const isPublished = product.status === 'published'
    const stock = product.quantity ?? 0
    const maxQty = Math.min(stock, MAX_QTY_PER_ITEM)

    lines.push({
      productId: product.id,
      productName: product.name,
      productSku: product.sku ?? null,
      price: product.price,
      quantity: Math.min(quantity, maxQty > 0 ? maxQty : quantity),
      imagePath: product.images?.[0]?.storage_path ?? null,
      available: isPublished && stock > 0,
      maxQty,
    })
  }

  return lines
}
