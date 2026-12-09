import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth/server'
import { getServiceRoleClient } from '@/lib/db/supabase-client'
import type { Order, OrderItem, OrderStatus } from '@/lib/db/types'
import { formatPrice } from '@/lib/utils'

// instant = false: prevents static generation of this dynamic route so that
// AdminSidebar's usePathname() is not evaluated without a real request URL.
export const instant = false

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending_payment: 'bg-yellow-900/30 text-yellow-400 border-yellow-700/40',
  paid:            'bg-green-900/30 text-green-400 border-green-700/40',
  canceled:        'bg-[#2e2e2e] text-[#8c8c8c] border-[#3e3e3e]',
  expired:         'bg-[#2e2e2e] text-[#8c8c8c] border-[#3e3e3e]',
  payment_failed:  'bg-red-900/30 text-red-400 border-red-700/40',
  refunded:        'bg-blue-900/30 text-blue-400 border-blue-700/40',
}

async function getOrder(id: string): Promise<(Order & { items: OrderItem[] }) | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null

  const supabase = getServiceRoleClient()
  const { data, error } = await supabase
    .from('orders')
    .select('*, items:order_items(*)')
    .eq('id', id)
    .maybeSingle()

  if (error || !data) return null
  return data as Order & { items: OrderItem[] }
}

interface OrderDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  // Same rationale as /admin/orders: cacheComponents caches each RSC independently.
  // connection() opts this component out of prerendering.
  await connection()
  await requireAdmin()
  const { id } = await params
  const order = await getOrder(id)

  if (!order) notFound()

  return (
    <div className="p-6 lg:p-8 max-w-4xl">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-2xl font-black text-[#f6f4ee]">Order</h1>
          <span className={`text-xs font-semibold px-2 py-1 rounded-full border ${STATUS_COLORS[order.status]}`}>
            {order.status.replace(/_/g, ' ')}
          </span>
        </div>
        <p className="text-[#8c8c8c] text-sm mt-1">
          <Link href="/admin/orders" className="hover:text-[#f6f4ee] transition-colors">Orders</Link>
          {` / ${order.id.slice(0, 8)}…`}
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Order details */}
        <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 space-y-4">
          <h2 className="text-[#f6f4ee] font-bold text-sm">Order Details</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Order ID" value={<code className="text-[#8c8c8c] font-mono text-xs">{order.id}</code>} />
            <Row label="Total" value={<span className="text-[#f3c41b] font-black">{formatPrice(order.amount_total / 100)}</span>} />
            <Row label="Currency" value={order.currency.toUpperCase()} />
            <Row label="Payment Status" value={order.payment_status} />
            <Row label="Created" value={new Date(order.created_at).toLocaleString('en-US')} />
            <Row label="Updated" value={new Date(order.updated_at).toLocaleString('en-US')} />
          </dl>
        </div>

        {/* Customer + Stripe */}
        <div className="bg-[#141414] border border-[#2e2e2e] rounded-xl p-5 space-y-4">
          <h2 className="text-[#f6f4ee] font-bold text-sm">Customer &amp; Payment</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Name" value={order.customer_name ?? '—'} />
            <Row label="Email" value={order.customer_email ?? '—'} />
            <Row label="Phone" value={order.customer_phone ?? '—'} />
            <Row
              label="Stripe Session"
              value={
                <code className="text-[#8c8c8c] font-mono text-xs break-all">{order.stripe_session_id}</code>
              }
            />
            {order.stripe_payment_intent && (
              <Row
                label="Payment Intent"
                value={
                  <code className="text-[#8c8c8c] font-mono text-xs break-all">{order.stripe_payment_intent}</code>
                }
              />
            )}
          </dl>
        </div>
      </div>

      {/* Line items */}
      <div className="mt-6 bg-[#141414] border border-[#2e2e2e] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2e2e2e]">
          <h2 className="text-[#f6f4ee] font-bold text-sm">Items ({order.items?.length ?? 0})</h2>
        </div>
        {(!order.items || order.items.length === 0) ? (
          <p className="text-[#8c8c8c] text-sm px-5 py-4">No items found.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2e2e2e]">
                <th className="text-left px-5 py-3 text-[#8c8c8c] font-medium">Product</th>
                <th className="text-right px-5 py-3 text-[#8c8c8c] font-medium">Unit</th>
                <th className="text-right px-5 py-3 text-[#8c8c8c] font-medium">Qty</th>
                <th className="text-right px-5 py-3 text-[#8c8c8c] font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-[#2e2e2e] last:border-0">
                  <td className="px-5 py-3 text-[#f6f4ee]">
                    {item.product_name}
                    {item.product_sku && (
                      <span className="block text-xs text-[#555]">SKU: {item.product_sku}</span>
                    )}
                    {item.product_id && (
                      <Link
                        href={`/admin/products/${item.product_id}/edit`}
                        className="text-xs text-[#f3c41b]/60 hover:text-[#f3c41b] transition-colors"
                      >
                        View product →
                      </Link>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right text-[#8c8c8c]">
                    {formatPrice(item.unit_price / 100)}
                  </td>
                  <td className="px-5 py-3 text-right text-[#f6f4ee] font-bold">
                    {item.quantity}
                  </td>
                  <td className="px-5 py-3 text-right text-[#f3c41b] font-black">
                    {formatPrice(item.amount / 100)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#2e2e2e]">
                <td colSpan={3} className="px-5 py-3 text-right text-[#8c8c8c] font-semibold">
                  Order Total
                </td>
                <td className="px-5 py-3 text-right text-[#f3c41b] font-black text-base">
                  {formatPrice(order.amount_total / 100)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* Security notice */}
      <div className="mt-6 px-4 py-3 bg-[#141414] border border-[#2e2e2e] rounded-xl">
        <p className="text-[#555] text-xs">
          Payment confirmation is verified exclusively via Stripe webhooks. Manual status changes
          are not permitted to prevent fraudulent confirmations.
        </p>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start gap-4">
      <dt className="text-[#8c8c8c] shrink-0">{label}</dt>
      <dd className="text-[#f6f4ee] text-right">{value}</dd>
    </div>
  )
}
