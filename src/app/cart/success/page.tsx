import type { Metadata } from 'next'
import CartSuccessClient from '@/components/shop/CartSuccessClient'
import { getServiceRoleClient } from '@/lib/db/supabase-client'
import type { Order } from '@/lib/db/types'

export const metadata: Metadata = {
  title: 'Order Status',
  robots: { index: false, follow: false },
}

// instant = false: dynamic route — reads searchParams and queries Supabase
export const instant = false

interface SuccessPageProps {
  searchParams: Promise<{ session_id?: string }>
}

export default async function CartSuccessPage({ searchParams }: SuccessPageProps) {
  const { session_id } = await searchParams

  let order: Pick<Order, 'id' | 'status' | 'payment_status' | 'amount_total'> | null = null

  if (session_id && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabase = getServiceRoleClient()
      const { data } = await supabase
        .from('orders')
        .select('id, status, payment_status, amount_total')
        .eq('stripe_session_id', session_id)
        .maybeSingle()
      order = data ?? null
    } catch {
      // Service role client unavailable — show generic pending state
    }
  }

  return <CartSuccessClient order={order} sessionId={session_id ?? null} />
}
