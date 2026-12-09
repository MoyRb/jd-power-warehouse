import { describe, it, expect } from 'vitest'
import { buildPickupMessage, buildWhatsAppUrl } from '../../src/lib/whatsapp-message'

const BASE = {
  orderId: '9614aa5d-2130-4008-9a18-ad099ac2a348',
  customerName: 'Jane Doe',
  items: [{ product_name: 'Product test1', quantity: 1 }],
  amountTotalCents: 3050,
  preferredDate: '2026-12-15',
}

describe('buildPickupMessage', () => {
  it('includes short order ref (first 8 chars of UUID)', () => {
    expect(buildPickupMessage(BASE)).toContain('#9614aa5d')
  })
  it('includes customer name', () => {
    expect(buildPickupMessage(BASE)).toContain('Jane Doe')
  })
  it('includes product name and quantity', () => {
    expect(buildPickupMessage(BASE)).toContain('Product test1 x1')
  })
  it('formats total as USD with 2 decimal places', () => {
    expect(buildPickupMessage(BASE)).toContain('$30.50 USD')
  })
  it('includes preferred pickup date', () => {
    expect(buildPickupMessage(BASE)).toContain('2026-12-15')
  })
  it('handles multiple items', () => {
    const msg = buildPickupMessage({
      ...BASE,
      items: [
        { product_name: 'Item A', quantity: 2 },
        { product_name: 'Item B', quantity: 1 },
      ],
    })
    expect(msg).toContain('Item A x2')
    expect(msg).toContain('Item B x1')
  })
  it('handles empty items array gracefully', () => {
    expect(() => buildPickupMessage({ ...BASE, items: [] })).not.toThrow()
  })
})

describe('buildWhatsAppUrl', () => {
  it('returns wa.me URL with encoded message', () => {
    const url = buildWhatsAppUrl('17085175535', 'Hello World')
    expect(url).toMatch(/^https:\/\/wa\.me\/17085175535\?text=/)
    expect(url).toContain(encodeURIComponent('Hello World'))
  })
  it('strips non-digit chars from number', () => {
    const url = buildWhatsAppUrl('+1 (708) 517-5535', 'Hi')
    expect(url).toContain('wa.me/17085175535')
  })
})
