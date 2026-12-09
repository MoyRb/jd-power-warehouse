'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react'
import type { CartItem } from '@/lib/db/types'

const STORAGE_KEY = 'jdpw_cart_v1'
const MAX_QTY_PER_ITEM = 10

interface CartContextValue {
  items: CartItem[]
  addItem(productId: string, qty?: number): void
  removeItem(productId: string): void
  updateQuantity(productId: string, qty: number): void
  clearCart(): void
  itemCount: number
  hydrated: boolean
}

const CartContext = createContext<CartContextValue | null>(null)

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

function parseItems(raw: string | null): CartItem[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return (parsed as CartItem[]).filter(
      (i) => typeof i.productId === 'string' && typeof i.quantity === 'number' && i.quantity > 0,
    )
  } catch {
    return []
  }
}

function writeItems(items: CartItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    // Notify other tabs via storage event
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
  } catch {
    // Storage unavailable — ignore
  }
}

function getSnapshot(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

function getServerSnapshot(): string | null {
  return null
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('storage', callback)
  return () => window.removeEventListener('storage', callback)
}

// ---------------------------------------------------------------------------
// CartProvider
// ---------------------------------------------------------------------------

export function CartProvider({ children }: { children: React.ReactNode }) {
  // useSyncExternalStore: canonical React pattern for client-side external stores.
  // Avoids setState-in-effect while handling SSR correctly (server snapshot = null).
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const items = useMemo(() => parseItems(raw), [raw])
  // useSyncExternalStore idiom: server snapshot = false, client snapshot = true.
  // This correctly reflects "are we running in the browser?" without setState-in-effect.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )

  const addItem = useCallback((productId: string, qty = 1) => {
    const current = parseItems(localStorage.getItem(STORAGE_KEY))
    const existing = current.find((i) => i.productId === productId)
    const next = existing
      ? current.map((i) =>
          i.productId === productId
            ? { ...i, quantity: Math.min(i.quantity + qty, MAX_QTY_PER_ITEM) }
            : i,
        )
      : [...current, { productId, quantity: Math.min(qty, MAX_QTY_PER_ITEM) }]
    writeItems(next)
  }, [])

  const removeItem = useCallback((productId: string) => {
    const current = parseItems(localStorage.getItem(STORAGE_KEY))
    writeItems(current.filter((i) => i.productId !== productId))
  }, [])

  const updateQuantity = useCallback((productId: string, qty: number) => {
    const current = parseItems(localStorage.getItem(STORAGE_KEY))
    const next =
      qty <= 0
        ? current.filter((i) => i.productId !== productId)
        : current.map((i) =>
            i.productId === productId
              ? { ...i, quantity: Math.min(qty, MAX_QTY_PER_ITEM) }
              : i,
          )
    writeItems(next)
  }, [])

  const clearCart = useCallback(() => {
    writeItems([])
  }, [])

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items])

  const value = useMemo<CartContextValue>(
    () => ({ items, addItem, removeItem, updateQuantity, clearCart, itemCount, hydrated }),
    [items, addItem, removeItem, updateQuantity, clearCart, itemCount, hydrated],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
