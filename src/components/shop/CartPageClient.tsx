'use client'

import { useEffect, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Minus, Plus, Trash2, ShoppingCart, ArrowRight, AlertCircle, MapPin, Phone, User, Mail } from 'lucide-react'
import { useCart } from '@/contexts/CartContext'
import { getCartLines } from '@/app/_actions/cart'
import { getProductImageSrc } from '@/lib/product-image'
import { formatPrice } from '@/lib/utils'
import { validateCustomerInfo } from '@/lib/checkout-validation'
import type { CartLine } from '@/lib/db/types'
import type { CustomerInfo, CustomerValidationError } from '@/lib/checkout-validation'

export default function CartPageClient() {
  const { items, updateQuantity, removeItem, clearCart, hydrated } = useCart()
  const [lines, setLines] = useState<CartLine[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [checkoutPending, startCheckout] = useTransition()

  // Customer info form state
  const [customer, setCustomer] = useState<Partial<CustomerInfo>>({})
  const [fieldErrors, setFieldErrors] = useState<CustomerValidationError[]>([])
  const [formTouched, setFormTouched] = useState(false)

  // Reload cart lines whenever items change (after hydration).
  // Skip when items is empty — the empty state is rendered via items.length check below,
  // so stale lines are never shown and setLines([]) is not needed.
  useEffect(() => {
    if (!hydrated || items.length === 0) return

    getCartLines(items)
      .then(setLines)
      .catch(() => setLoadError('Failed to load cart details. Please refresh.'))
  }, [items, hydrated])

  function handleCustomerChange(field: keyof CustomerInfo, value: string) {
    const updated = { ...customer, [field]: value }
    setCustomer(updated)
    // Clear field error when user starts typing
    if (formTouched) {
      setFieldErrors((prev) => prev.filter((e) => e.field !== field))
    }
  }

  function getFieldError(field: keyof CustomerInfo): string | undefined {
    return fieldErrors.find((e) => e.field === field)?.message
  }

  async function handleCheckout() {
    setCheckoutError(null)
    setFormTouched(true)

    // Client-side validation
    const validation = validateCustomerInfo(customer)
    if (!validation.ok) {
      setFieldErrors(validation.errors)
      return
    }
    setFieldErrors([])

    const availableItems = lines
      .filter((l) => l.available)
      .map((l) => ({ productId: l.productId, quantity: l.quantity }))

    if (availableItems.length === 0) {
      setCheckoutError('No available items to checkout.')
      return
    }

    startCheckout(async () => {
      try {
        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: availableItems,
            customer: validation.normalized,
          }),
        })
        const data = (await res.json()) as { url?: string; error?: string }
        if (!res.ok || !data.url) {
          setCheckoutError(data.error ?? 'Checkout failed. Please try again.')
          return
        }
        // Redirect to Stripe Checkout
        window.location.href = data.url
      } catch {
        setCheckoutError('Network error. Please try again.')
      }
    })
  }

  // ── Loading state ──────────────────────────────────────────────────────────
  if (!hydrated) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <div className="w-8 h-8 border-2 border-[#f3c41b] border-t-transparent rounded-full animate-spin mx-auto" />
      </div>
    )
  }

  // ── Empty state ────────────────────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <ShoppingCart className="w-16 h-16 text-[#2e2e2e] mx-auto mb-6" />
        <h1 className="text-2xl font-black text-[#f6f4ee] mb-3">Your cart is empty</h1>
        <p className="text-[#8c8c8c] text-sm mb-8">
          Browse our inventory and add items to get started.
        </p>
        <Link
          href="/shop"
          className="inline-flex items-center gap-2 bg-[#f3c41b] text-[#0f0f0f] font-black px-8 py-3.5 rounded-xl hover:bg-[#e8b818] transition-colors"
        >
          Browse Inventory
        </Link>
      </div>
    )
  }

  const availableLines = lines.filter((l) => l.available)
  const unavailableLines = lines.filter((l) => !l.available)
  const subtotal = availableLines.reduce((sum, l) => sum + l.price * l.quantity, 0)

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-[#f6f4ee]">Shopping Cart</h1>
        <p className="text-[#8c8c8c] text-sm mt-1">
          {items.reduce((s, i) => s + i.quantity, 0)} item{items.reduce((s, i) => s + i.quantity, 0) !== 1 ? 's' : ''}
        </p>
      </div>

      {loadError && (
        <div className="mb-6 px-4 py-3 bg-red-900/20 border border-red-700/40 rounded-xl flex items-center gap-3">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <p className="text-red-400 text-sm">{loadError}</p>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-8 items-start">
        {/* Line items */}
        <div className="lg:col-span-2 space-y-3">
          {/* Available items */}
          {lines.length === 0 ? (
            <div className="text-center py-10 text-[#8c8c8c] text-sm">Loading items…</div>
          ) : (
            availableLines.map((line) => (
              <CartLineRow
                key={line.productId}
                line={line}
                onUpdateQty={(qty) => updateQuantity(line.productId, qty)}
                onRemove={() => removeItem(line.productId)}
              />
            ))
          )}

          {/* Unavailable items */}
          {unavailableLines.length > 0 && (
            <div className="mt-6">
              <p className="text-[#8c8c8c] text-xs font-semibold uppercase tracking-widest mb-3">
                Unavailable Items
              </p>
              {unavailableLines.map((line) => (
                <CartLineRow
                  key={line.productId}
                  line={line}
                  onUpdateQty={(qty) => updateQuantity(line.productId, qty)}
                  onRemove={() => removeItem(line.productId)}
                  disabled
                />
              ))}
            </div>
          )}

          {/* Clear cart */}
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs text-[#555] hover:text-red-400 transition-colors mt-2"
            >
              Clear entire cart
            </button>
          )}
        </div>

        {/* Order summary + customer form */}
        <div className="space-y-4 sticky top-24">
          {/* Local Pickup notice */}
          <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#f3c41b] shrink-0 mt-0.5" />
              <div>
                <p className="text-[#f6f4ee] font-bold text-sm">Local Pickup — Homer Glen, IL</p>
                <p className="text-[#8c8c8c] text-xs mt-1 leading-relaxed">
                  This is a pickup-only order. After payment, contact us to schedule your pickup.
                  Exact address shared upon confirmation.
                </p>
              </div>
            </div>
          </div>

          {/* Customer info form */}
          <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 space-y-4">
            <h2 className="text-[#f6f4ee] font-bold text-sm">Your Contact Info</h2>
            <p className="text-[#8c8c8c] text-xs">
              Required to coordinate pickup and send your receipt.
            </p>

            <CustomerField
              id="checkout-name"
              label="Full Name"
              icon={<User className="w-3.5 h-3.5" />}
              type="text"
              placeholder="Jane Smith"
              value={customer.name ?? ''}
              onChange={(v) => handleCustomerChange('name', v)}
              error={getFieldError('name')}
              autoComplete="name"
            />

            <CustomerField
              id="checkout-email"
              label="Email Address"
              icon={<Mail className="w-3.5 h-3.5" />}
              type="email"
              placeholder="jane@example.com"
              value={customer.email ?? ''}
              onChange={(v) => handleCustomerChange('email', v)}
              error={getFieldError('email')}
              autoComplete="email"
            />

            <CustomerField
              id="checkout-phone"
              label="Phone Number"
              icon={<Phone className="w-3.5 h-3.5" />}
              type="tel"
              placeholder="(708) 555-0100"
              value={customer.phone ?? ''}
              onChange={(v) => handleCustomerChange('phone', v)}
              error={getFieldError('phone')}
              autoComplete="tel"
            />
          </div>

          {/* Order summary */}
          <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 space-y-4">
            <h2 className="text-[#f6f4ee] font-bold text-sm">Order Summary</h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#8c8c8c]">
                <span>Subtotal ({availableLines.reduce((s, l) => s + l.quantity, 0)} items)</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#8c8c8c]">
                <span>Shipping</span>
                <span className="text-[#f3c41b] font-medium">Free pickup</span>
              </div>
              <div className="border-t border-[#2e2e2e] pt-2 flex justify-between text-[#f6f4ee] font-bold text-base">
                <span>Total</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
            </div>

            {checkoutError && (
              <div className="px-3 py-2 bg-red-900/20 border border-red-700/40 rounded-lg">
                <p className="text-red-400 text-xs">{checkoutError}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkoutPending || availableLines.length === 0}
              className="w-full flex items-center justify-center gap-2 bg-[#f3c41b] text-[#0f0f0f] font-black py-3.5 rounded-xl hover:bg-[#e8b818] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {checkoutPending ? (
                <>
                  <span className="w-4 h-4 border-2 border-[#0f0f0f]/40 border-t-[#0f0f0f] rounded-full animate-spin" />
                  Redirecting…
                </>
              ) : (
                <>
                  Proceed to Checkout
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <Link
              href="/shop"
              className="block text-center text-xs text-[#8c8c8c] hover:text-[#f6f4ee] transition-colors"
            >
              ← Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Customer field ─────────────────────────────────────────────────────────

function CustomerField({
  id,
  label,
  icon,
  type,
  placeholder,
  value,
  onChange,
  error,
  autoComplete,
}: {
  id: string
  label: string
  icon: React.ReactNode
  type: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  error?: string
  autoComplete?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-[#8c8c8c] mb-1.5 flex items-center gap-1.5">
        {icon}
        {label}
      </label>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        className={`w-full bg-[#0f0f0f] border rounded-lg px-3 py-2 text-sm text-[#f6f4ee] placeholder-[#555] focus:outline-none focus:ring-1 transition-colors ${
          error
            ? 'border-red-700/60 focus:ring-red-700/40'
            : 'border-[#2e2e2e] focus:ring-[#f3c41b]/40 focus:border-[#f3c41b]/40'
        }`}
      />
      {error && (
        <p className="text-red-400 text-xs mt-1">{error}</p>
      )}
    </div>
  )
}

// ── Cart line row ──────────────────────────────────────────────────────────

function CartLineRow({
  line,
  onUpdateQty,
  onRemove,
  disabled = false,
}: {
  line: CartLine
  onUpdateQty: (qty: number) => void
  onRemove: () => void
  disabled?: boolean
}) {
  const src = line.imagePath ? getProductImageSrc(line.imagePath) : null

  return (
    <div className={`flex gap-4 p-4 bg-[#141414] border rounded-xl transition-colors ${
      disabled ? 'border-[#2e2e2e] opacity-60' : 'border-[#2e2e2e] hover:border-[#f3c41b]/20'
    }`}>
      {/* Image */}
      <div className="w-20 h-20 rounded-lg bg-[#1a1a1a] border border-[#2e2e2e] overflow-hidden shrink-0">
        {src ? (
          <Image src={src} alt={line.productName} width={80} height={80} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#555] text-xs text-center px-2">
            No image
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link
              href={`/shop/${line.productId}`}
              className="text-[#f6f4ee] font-bold text-sm hover:text-[#f3c41b] transition-colors line-clamp-2"
            >
              {line.productName}
            </Link>
            {line.productSku && (
              <p className="text-[#555] text-xs mt-0.5">SKU: {line.productSku}</p>
            )}
            {disabled && (
              <p className="text-red-400 text-xs mt-0.5">No longer available</p>
            )}
          </div>
          <span className="text-[#f3c41b] font-black text-sm shrink-0">
            {formatPrice(line.price * line.quantity)}
          </span>
        </div>

        <div className="flex items-center justify-between mt-3">
          {/* Quantity controls */}
          {!disabled && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateQty(line.quantity - 1)}
                className="w-7 h-7 rounded-lg bg-[#2e2e2e] text-[#f6f4ee] flex items-center justify-center hover:bg-[#3e3e3e] transition-colors disabled:opacity-30"
                disabled={line.quantity <= 1}
                aria-label="Decrease quantity"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="w-8 text-center text-[#f6f4ee] text-sm font-bold">{line.quantity}</span>
              <button
                type="button"
                onClick={() => onUpdateQty(line.quantity + 1)}
                className="w-7 h-7 rounded-lg bg-[#2e2e2e] text-[#f6f4ee] flex items-center justify-center hover:bg-[#3e3e3e] transition-colors disabled:opacity-30"
                disabled={line.quantity >= line.maxQty}
                aria-label="Increase quantity"
              >
                <Plus className="w-3 h-3" />
              </button>
              <span className="text-[#555] text-xs ml-1">{formatPrice(line.price)} each</span>
            </div>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="ml-auto text-[#555] hover:text-red-400 transition-colors"
            aria-label="Remove item"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
