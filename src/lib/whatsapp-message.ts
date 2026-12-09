/**
 * Pure WhatsApp message builder — no Next.js or Supabase dependencies.
 * Used by CartSuccessClient to construct the pickup coordination message.
 */

export interface PickupMessageParams {
  orderId: string         // UUID — first 8 chars used as display ref
  customerName: string
  items: Array<{ product_name: string; quantity: number }>
  amountTotalCents: number
  preferredDate: string   // YYYY-MM-DD, e.g. "2026-12-15"
}

export function buildPickupMessage(params: PickupMessageParams): string {
  const { orderId, customerName, items, amountTotalCents, preferredDate } = params

  const shortRef = orderId.slice(0, 8)
  const totalUsd = (amountTotalCents / 100).toFixed(2)

  const itemLines =
    items.length > 0
      ? items.map((i) => `- ${i.product_name} x${i.quantity}`).join('\n')
      : '- (no items)'

  return [
    'Hello JD Power Warehouse!',
    '',
    'I have completed my payment and would like to schedule my pickup.',
    '',
    `Order: #${shortRef}`,
    `Name: ${customerName}`,
    '',
    'Items:',
    itemLines,
    '',
    `Total Paid: $${totalUsd} USD`,
    `Preferred Pickup Date: ${preferredDate}`,
    '',
    'Could you please confirm availability, pickup time and location?',
    '',
    'Thank you!',
  ].join('\n')
}

/**
 * Builds a wa.me deep-link URL with a pre-filled message.
 * Strips all non-digit characters from the phone number so both
 * "+1 (708) 517-5535" and "17085175535" produce the same URL.
 */
export function buildWhatsAppUrl(waNumber: string, message: string): string {
  const digits = waNumber.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}
