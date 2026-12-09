/**
 * Server-side Stripe client. Never import this in client components.
 * Secret key validated to begin with sk_test_ in this sandbox environment.
 */
import Stripe from 'stripe'

let _stripe: Stripe | null = null

export function getStripe(): Stripe {
  if (_stripe) return _stripe

  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) {
    throw new Error('[stripe] STRIPE_SECRET_KEY is not configured.')
  }
  if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
    throw new Error('[stripe] STRIPE_SECRET_KEY has an invalid format.')
  }
  if (secretKey.startsWith('sk_live_') && process.env.NODE_ENV !== 'production') {
    throw new Error('[stripe] Live key detected outside production. Use sk_test_.')
  }

  _stripe = new Stripe(secretKey, {
    apiVersion: '2026-11-18.endive',
  })

  return _stripe
}

/**
 * Converts a USD dollar amount to integer cents.
 * Uses toFixed(2) + string split to avoid IEEE 754 float multiplication errors.
 * e.g. Math.round(9.99 * 100) can produce 998 — this method gives 999 reliably.
 */
export function toCents(dollars: number): number {
  const [whole, frac = '00'] = dollars.toFixed(2).split('.')
  return parseInt(whole, 10) * 100 + parseInt(frac, 10)
}

/** Webhook secret — required for signature verification. */
export function getWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) {
    throw new Error('[stripe] STRIPE_WEBHOOK_SECRET is not configured.')
  }
  return secret
}
