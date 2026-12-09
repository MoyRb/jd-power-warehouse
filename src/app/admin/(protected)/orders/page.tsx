import { connection } from 'next/server'
import { requireAdmin } from '@/lib/auth/server'
import { getServiceRoleClient } from '@/lib/db/supabase-client'
import Link from 'next/link'
import type { Order, OrderStatus } from '@/lib/db/types'
import { formatPrice } from '@/lib/utils'

export const instant = false

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending_payment: 'bg-yellow-900/30 text-yellow-400 border-yellow-700/40',
  paid:            'bg-green-900/30 text-green-400 border-green-700/40',
  canceled:        'bg-[#2e2e2e] text-[#8c8c8c] border-[#3e3e3e]',
  expired:         'bg-[#2e2e2e] text-[#8c8c8c] border-[#3e3e3e]',
  payment_failed:  'bg-red-900/30 text-red-400 border-red-700/40',
  refunded:        'bg-blue-900/30 text-blue-400 border-blue-700/40',
}

async function listOrders(status?: OrderStatus): Promise<Order[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return []

  const supabase = getServiceRoleClient()
  let query = supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100)

  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) {
    console.error('[orders] list error:', error.message)
    return []
  }
  return (data ?? []) as Order[]
}

interface OrdersPageProps {
  searchParams: Promise<{ status?: string }>
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  // With cacheComponents: true each RSC is a separate cache unit.
  // connection() marks this component as request-time only so the prerender
  // analysis does not flag Supabase's internal Date.now() (JWT expiry check).
  await connection()
  await requireAdmin()
  const { status } = await searchParams
  const validStatus = (
    ['pending_payment', 'paid', 'canceled', 'expired', 'payment_failed', 'refunded'] as OrderStatus[]
  ).includes(status as OrderStatus)
    ? (status as OrderStatus)
    : undefined

  const orders = await listOrders(validStatus)

  const tabs: { label: string; value: string }[] = [
    { label: 'All',     value: '' },
    { label: 'Paid',    value: 'paid' },
    { label: 'Pending', value: 'pending_payment' },
    { label: 'Expired', value: 'expired' },
    { label: 'Failed',  value: 'payment_failed' },
    { label: 'Refunded', value: 'refunded' },
  ]

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-[#f6f4ee]">Orders</h1>
        <p className="text-[#8c8c8c] text-sm mt-1">{orders.length} order{orders.length !== 1 ? 's' : ''}</p>
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((tab) => (
          <Link
            key={tab.value}
            href={tab.value ? `/admin/orders?status=${tab.value}` : '/admin/orders'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              (tab.value === '' && !validStatus) || tab.value === validStatus
                ? 'bg-[#f3c41b]/10 text-[#f3c41b] border-[#f3c41b]/30'
                : 'text-[#8c8c8c] border-[#2e2e2e] hover:text-[#f6f4ee] hover:border-[#3e3e3e]'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {!process.env.NEXT_PUBLIC_SUPABASE_URL && (
        <div className="mb-6 px-4 py-3 bg-yellow-900/20 border border-yellow-700/40 rounded-xl">
          <p className="text-yellow-400 text-sm">
            Supabase not configured — orders require a live database connection.
          </p>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="text-center py-16 text-[#8c8c8c] text-sm">No orders found.</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#2e2e2e]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2e2e2e] bg-[#141414]">
                <th className="text-left px-4 py-3 text-[#8c8c8c] font-medium">Order ID</th>
                <th className="text-left px-4 py-3 text-[#8c8c8c] font-medium">Customer</th>
                <th className="text-left px-4 py-3 text-[#8c8c8c] font-medium">Total</th>
                <th className="text-left px-4 py-3 text-[#8c8c8c] font-medium">Status</th>
                <th className="text-left px-4 py-3 text-[#8c8c8c] font-medium">Date</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="bg-[#0f0f0f]">
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-[#2e2e2e] hover:bg-[#141414] transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-[#8c8c8c]">
                    {order.id.slice(0, 8)}…
                  </td>
                  <td className="px-4 py-3 text-[#f6f4ee]">
                    {order.customer_name ?? order.customer_email ?? '—'}
                    {order.customer_name && order.customer_email && (
                      <span className="block text-xs text-[#8c8c8c]">{order.customer_email}</span>
                    )}
                    {order.customer_phone && (
                      <span className="block text-xs text-[#555]">{order.customer_phone}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#f3c41b] font-black">
                    {formatPrice(order.amount_total / 100)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full border ${STATUS_COLORS[order.status]}`}>
                      {order.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#8c8c8c] text-xs">
                    {new Date(order.created_at).toLocaleDateString('en-US', {
                      month: 'short', day: 'numeric', year: 'numeric',
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="text-xs text-[#f3c41b] hover:underline font-medium"
                    >
                      View →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
