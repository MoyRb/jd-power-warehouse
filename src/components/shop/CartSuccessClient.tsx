'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { CheckCircle, Clock, AlertCircle, Mail, MapPin } from 'lucide-react'
import { useCart } from '@/contexts/CartContext'
import { SITE_CONFIG } from '@/lib/site-config'
import { formatPrice } from '@/lib/utils'
import type { Order } from '@/lib/db/types'

interface Props {
  order: Pick<Order, 'id' | 'status' | 'payment_status' | 'amount_total'> | null
  sessionId: string | null
}

export default function CartSuccessClient({ order, sessionId }: Props) {
  const { clearCart } = useCart()

  // Clear cart only when order is confirmed paid. For pending/unknown states,
  // we keep the cart so the buyer can retry if payment ultimately fails.
  useEffect(() => {
    if (order?.status === 'paid') {
      clearCart()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.status])

  if (order?.status === 'paid') {
    return <PaidState order={order} />
  }

  if (order?.status === 'pending_payment') {
    return <PendingState sessionId={sessionId} />
  }

  // Order not found or DB unavailable — payment may have been processed.
  // Show contact info so buyer can get help without false confirmation.
  return <UnknownState sessionId={sessionId} />
}

// ── Paid: order confirmed by webhook ──────────────────────────────────────────

function PaidState({ order }: { order: Pick<Order, 'amount_total'> }) {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center">
      <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-6" />
      <h1 className="text-3xl font-black text-[#f6f4ee] mb-3">Order Confirmed</h1>
      <p className="text-[#8c8c8c] text-base mb-2">
        Payment of <span className="text-[#f3c41b] font-bold">{formatPrice(order.amount_total / 100)}</span> confirmed.
      </p>
      <p className="text-[#8c8c8c] text-sm mb-8">
        Contact us to arrange pickup.
      </p>

      <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-6 text-left space-y-4 mb-10">
        <div className="flex items-start gap-3">
          <MapPin className="w-5 h-5 text-[#f3c41b] shrink-0 mt-0.5" />
          <div>
            <p className="text-[#f6f4ee] font-semibold text-sm">Local Pickup</p>
            <p className="text-[#8c8c8c] text-sm">{SITE_CONFIG.location.display}</p>
            <p className="text-[#8c8c8c] text-sm">{SITE_CONFIG.hours.display}</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Mail className="w-5 h-5 text-[#f3c41b] shrink-0 mt-0.5" />
          <div>
            <p className="text-[#f6f4ee] font-semibold text-sm">Contact us to schedule pickup</p>
            <a href={`mailto:${SITE_CONFIG.email}`} className="text-[#f3c41b] text-sm hover:underline">
              {SITE_CONFIG.email}
            </a>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link href="/shop" className="inline-flex items-center justify-center gap-2 bg-[#f3c41b] text-[#0f0f0f] font-black px-8 py-3.5 rounded-xl hover:bg-[#e8b818] transition-colors">
          Continue Shopping
        </Link>
        <Link href="/" className="inline-flex items-center justify-center gap-2 bg-[#141414] border border-[#2e2e2e] text-[#f6f4ee] font-bold px-8 py-3.5 rounded-xl hover:border-[#f3c41b]/40 transition-colors">
          Back to Home
        </Link>
      </div>
    </div>
  )
}

// ── Pending: payment submitted but webhook not yet received ───────────────────

function PendingState({ sessionId }: { sessionId: string | null }) {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center">
      <Clock className="w-16 h-16 text-yellow-500 mx-auto mb-6 animate-pulse" />
      <h1 className="text-3xl font-black text-[#f6f4ee] mb-3">Payment Processing</h1>
      <p className="text-[#8c8c8c] text-base mb-8 leading-relaxed">
        Your payment is being confirmed. This usually takes a few seconds. If you paid
        successfully, your order will be confirmed shortly — you do not need to pay again.
      </p>

      <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 text-left mb-10 space-y-3">
        <p className="text-[#8c8c8c] text-sm">
          If this page does not update, contact us and include your payment reference:
        </p>
        {sessionId && (
          <code className="block text-xs text-[#555] font-mono break-all">{sessionId}</code>
        )}
        <a href={`mailto:${SITE_CONFIG.email}`} className="inline-block text-[#f3c41b] text-sm hover:underline">
          {SITE_CONFIG.email}
        </a>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link href="/shop" className="inline-flex items-center justify-center gap-2 bg-[#f3c41b] text-[#0f0f0f] font-black px-8 py-3.5 rounded-xl hover:bg-[#e8b818] transition-colors">
          Continue Shopping
        </Link>
      </div>
    </div>
  )
}

// ── Unknown: no order found in DB ─────────────────────────────────────────────

function UnknownState({ sessionId }: { sessionId: string | null }) {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center">
      <AlertCircle className="w-16 h-16 text-[#8c8c8c] mx-auto mb-6" />
      <h1 className="text-3xl font-black text-[#f6f4ee] mb-3">Order Not Found</h1>
      <p className="text-[#8c8c8c] text-base mb-8 leading-relaxed">
        We could not locate an order for this session. If you completed a payment, please
        contact us — we will verify with Stripe and confirm your order manually.
      </p>

      <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 text-left mb-10 space-y-3">
        <p className="text-[#f6f4ee] font-semibold text-sm">Contact us with your payment reference:</p>
        {sessionId && (
          <code className="block text-xs text-[#555] font-mono break-all">{sessionId}</code>
        )}
        <a href={`mailto:${SITE_CONFIG.email}`} className="inline-block text-[#f3c41b] text-sm hover:underline">
          {SITE_CONFIG.email}
        </a>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link href="/shop" className="inline-flex items-center justify-center gap-2 bg-[#f3c41b] text-[#0f0f0f] font-black px-8 py-3.5 rounded-xl hover:bg-[#e8b818] transition-colors">
          Browse Shop
        </Link>
        <Link href="/" className="inline-flex items-center justify-center gap-2 bg-[#141414] border border-[#2e2e2e] text-[#f6f4ee] font-bold px-8 py-3.5 rounded-xl hover:border-[#f3c41b]/40 transition-colors">
          Back to Home
        </Link>
      </div>
    </div>
  )
}
