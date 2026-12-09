'use client'

import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'
import { useCart } from '@/contexts/CartContext'

export default function NavCartIcon() {
  const { itemCount, hydrated } = useCart()

  return (
    <Link
      href="/cart"
      aria-label={`Shopping cart${itemCount > 0 ? `, ${itemCount} item${itemCount !== 1 ? 's' : ''}` : ''}`}
      className="relative p-2 rounded-xl text-[#f6f4ee]/70 hover:text-[#f6f4ee] hover:bg-[#1e1e1e] transition-colors"
    >
      <ShoppingCart className="w-5 h-5" />
      {hydrated && itemCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 bg-[#f3c41b] text-[#0f0f0f] text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center leading-none"
        >
          {itemCount > 99 ? '99+' : itemCount}
        </span>
      )}
    </Link>
  )
}
