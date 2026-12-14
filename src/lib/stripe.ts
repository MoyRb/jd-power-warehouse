/**
 * Server-side Stripe client. Never import this in client components.
 * Accepts standard secret keys (sk_test_ / sk_live_) and restricted keys
 * (rk_test_ / rk_live_). Public keys (pk_) are always rejected.
 */
import Stripe from 'stripe'

let _stripe: Stripe | null = null

/**
 * Validates a Stripe secret key format.
 * Throws a descriptive error on invalid input — never logs or surfaces the key.
 *
 * @param key     - The raw key value from the environment variable.
 * @param nodeEnv - The current NODE_ENV (injected for testability).
 */
export function validateStripeKey(key: string, nodeEnv = process.env.NODE_ENV): void {
  const isValid =
    key.startsWith('sk_test_') ||
    key.startsWith('sk_live_') ||
    key.startsWith('rk_test_') ||
    key.startsWith('rk_live_')

  if (!isValid) {
    // Do NOT include the key value in this message.
    throw new Error(
      '[stripe] STRIPE_SECRET_KEY has an invalid format. ' +
      'Expected sk_test_, sk_live_, rk_test_, or rk_live_. ' +
      'Public keys (pk_) must never be used server-side.',
    )
  }

  const isLiveKey = key.startsWith('sk_live_') || key.startsWith('rk_live_')
  if (isLiveKey && nodeEnv !== 'production') {
    throw new Error('[stripe] Live key detected outside production. Use sk_test_ or rk_test_.')
  }
}

export function getStripe(): Stripe {
  if (_stripe) return _stripe

  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) {
    throw new Error('[stripe] STRIPE_SECRET_KEY is not configured.')
  }

  validateStripeKey(secretKey)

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
