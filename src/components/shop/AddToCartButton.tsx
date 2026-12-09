'use client'

import { useState } from 'react'
import { ShoppingCart, Check } from 'lucide-react'
import { useCart } from '@/contexts/CartContext'

interface AddToCartButtonProps {
  productId: string
  available: boolean
  variant?: 'full' | 'compact'
}

export default function AddToCartButton({
  productId,
  available,
  variant = 'full',
}: AddToCartButtonProps) {
  const { addItem } = useCart()
  const [added, setAdded] = useState(false)

  function handleAdd(e?: React.MouseEvent) {
    e?.preventDefault()
    e?.stopPropagation()
    if (!available) return
    addItem(productId)
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  if (!available) {
    return (
      <button
        type="button"
        disabled
        className={`${variant === 'full' ? 'w-full py-3.5' : 'py-2.5'} px-4 bg-[#2e2e2e] text-[#555] font-bold text-sm rounded-xl cursor-not-allowed flex items-center justify-center gap-2`}
      >
        Out of Stock
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      className={`${variant === 'full' ? 'w-full py-3.5' : 'py-2.5'} px-4 font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 ${
        added
          ? 'bg-green-600 text-white'
          : 'bg-[#f3c41b] text-[#0f0f0f] hover:bg-[#e8b818] active:scale-95'
      }`}
    >
      {added ? (
        <>
          <Check className="w-4 h-4" />
          Added!
        </>
      ) : (
        <>
          <ShoppingCart className="w-4 h-4" />
          Add to Cart
        </>
      )}
    </button>
  )
}
