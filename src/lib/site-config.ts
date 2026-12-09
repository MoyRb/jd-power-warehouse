/**
 * Central business configuration for JD Power Warehouse.
 * All public-facing contact data is sourced from here.
 *
 * PENDING (required before go-live):
 *  - WHATSAPP: confirm whether +17085175535 uses WhatsApp
 *  - FACEBOOK: official Facebook page URL
 *  - INSTAGRAM: official Instagram profile URL
 */
export const SITE_CONFIG = {
  name: 'JD Power Warehouse',
  url: 'https://www.jd-power-warehouse.com',
  email: 'contact@jd-power-warehouse.com',

  // ── Phone — confirmed by business owner ────────────────────────────────────
  phone: {
    display: '+1 (708) 517-5535',
    link: '+17085175535',      // tel: href — digits only
  },

  // ── WhatsApp — PENDING: confirm that +17085175535 uses WhatsApp ────────────
  // Using business phone number. Enable FloatingWhatsApp once confirmed.
  whatsapp: '17085175535',

  location: {
    city: 'Homer Glen',
    state: 'Illinois',
    stateCode: 'IL',
    country: 'US',
    display: 'Homer Glen, IL',
    mapsQuery: 'Homer+Glen,+IL',
    // streetAddress: undefined,  // TODO: confirm street address for JSON-LD
  },

  hours: {
    display: 'Daily 6am–10pm',
    opens: '06:00',
    closes: '22:00',
    days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  },

  // ── Social — PENDING real accounts from business owner ─────────────────────
  social: {
    // facebook: 'https://www.facebook.com/jdpowerwarehouse',  // TODO
    // instagram: 'https://www.instagram.com/jdpowerwarehouse', // TODO
  },

  seo: {
    title: 'JD Power Warehouse — Discount Home Improvement & Tools in Homer Glen, IL',
    description:
      'Save up to 70% on power tools, outdoor furniture, lawn equipment, grills, and hardware in Homer Glen, IL. Daily overstock deals at JD Power Warehouse.',
    keywords: [
      'liquidation', 'overstock', 'tools', 'outdoor furniture', 'power tools',
      'Homer Glen IL', 'home improvement', 'discount tools',
      'warehouse sale',
    ],
  },
} as const
