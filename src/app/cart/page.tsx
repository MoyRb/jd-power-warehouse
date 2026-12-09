import type { Metadata } from 'next'
import CartPageClient from '@/components/shop/CartPageClient'

export const metadata: Metadata = {
  title: 'Shopping Cart',
  description: 'Review your selected items and proceed to checkout.',
  robots: { index: false, follow: true },
}

export default function CartPage() {
  return <CartPageClient />
}
