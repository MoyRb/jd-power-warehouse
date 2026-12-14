/**
 * Stripe key validation tests.
 *
 * Tests the validateStripeKey() pure function exported from src/lib/stripe.ts.
 * No real Stripe SDK calls are made; this is format + environment validation only.
 */
import { describe, it, expect } from 'vitest'
import { validateStripeKey } from '../../src/lib/stripe'

// ---------------------------------------------------------------------------
// Valid test keys — accepted in non-production
// ---------------------------------------------------------------------------

describe('validateStripeKey — valid test keys', () => {
  it('accepts sk_test_ key in development', () => {
    expect(() => validateStripeKey('sk_test_abc123', 'development')).not.toThrow()
  })

  it('accepts sk_test_ key in test', () => {
    expect(() => validateStripeKey('sk_test_abc123', 'test')).not.toThrow()
  })

  it('accepts rk_test_ restricted key in development', () => {
    expect(() => validateStripeKey('rk_test_abc123', 'development')).not.toThrow()
  })

  it('accepts rk_test_ restricted key in test', () => {
    expect(() => validateStripeKey('rk_test_abc123', 'test')).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// Valid live keys — only accepted in production
// ---------------------------------------------------------------------------

describe('validateStripeKey — live keys in production', () => {
  it('accepts sk_live_ key in production', () => {
    expect(() => validateStripeKey('sk_live_abc123', 'production')).not.toThrow()
  })

  it('accepts rk_live_ restricted key in production', () => {
    expect(() => validateStripeKey('rk_live_abc123', 'production')).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// Live keys outside production — rejected
// ---------------------------------------------------------------------------

describe('validateStripeKey — live keys outside production', () => {
  it('rejects sk_live_ in development', () => {
    expect(() => validateStripeKey('sk_live_abc123', 'development')).toThrow(
      'Live key detected outside production',
    )
  })

  it('rejects sk_live_ in test', () => {
    expect(() => validateStripeKey('sk_live_abc123', 'test')).toThrow(
      'Live key detected outside production',
    )
  })

  it('rejects rk_live_ in development', () => {
    expect(() => validateStripeKey('rk_live_abc123', 'development')).toThrow(
      'Live key detected outside production',
    )
  })

  it('rejects rk_live_ in test', () => {
    expect(() => validateStripeKey('rk_live_abc123', 'test')).toThrow(
      'Live key detected outside production',
    )
  })
})

// ---------------------------------------------------------------------------
// Invalid formats — always rejected
// ---------------------------------------------------------------------------

describe('validateStripeKey — invalid formats', () => {
  it('rejects public test key pk_test_', () => {
    expect(() => validateStripeKey('pk_test_abc123', 'development')).toThrow('invalid format')
  })

  it('rejects public live key pk_live_', () => {
    expect(() => validateStripeKey('pk_live_abc123', 'production')).toThrow('invalid format')
  })

  it('rejects empty string', () => {
    expect(() => validateStripeKey('', 'development')).toThrow('invalid format')
  })

  it('rejects arbitrary garbage value', () => {
    expect(() => validateStripeKey('not_a_stripe_key', 'development')).toThrow('invalid format')
  })

  it('rejects key with correct prefix but wrong separator (sk_test without underscore suffix)', () => {
    // sk_test alone (not sk_test_) is not a valid prefix
    expect(() => validateStripeKey('sk_testXYZ', 'development')).toThrow('invalid format')
  })

  it('error message does NOT contain the key value (no key leakage in logs)', () => {
    const key = 'pk_test_supersecret'
    let errorMessage = ''
    try {
      validateStripeKey(key, 'development')
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err)
    }
    expect(errorMessage).not.toContain('supersecret')
    expect(errorMessage).not.toContain(key)
  })
})
