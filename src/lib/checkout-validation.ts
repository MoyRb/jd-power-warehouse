/**
 * checkout-validation.ts — Pure customer info validation for checkout
 *
 * No framework dependencies — safely importable in Vitest unit tests.
 */

export interface CustomerInfo {
  name: string
  email: string
  phone: string
}

export interface CustomerValidationError {
  field: keyof CustomerInfo
  message: string
}

export type CustomerValidationResult =
  | { ok: true; normalized: CustomerInfo; errors: [] }
  | { ok: false; errors: CustomerValidationError[] }

const MAX_NAME = 100
const MAX_EMAIL = 254
const MAX_PHONE = 30
const MIN_PHONE_DIGITS = 7

export function normalizePhone(raw: string): string {
  return raw.trim().replace(/[^\d+\-() ]/g, '')
}

export function validateCustomerInfo(
  raw: Partial<Record<keyof CustomerInfo, string>>,
): CustomerValidationResult {
  const errors: CustomerValidationError[] = []

  // ── Name ──────────────────────────────────────────────────────────────────
  const name = (raw.name ?? '').trim()
  if (!name) {
    errors.push({ field: 'name', message: 'Full name is required.' })
  } else if (name.length > MAX_NAME) {
    errors.push({ field: 'name', message: `Name must be ${MAX_NAME} characters or fewer.` })
  }

  // ── Email ─────────────────────────────────────────────────────────────────
  const email = (raw.email ?? '').trim().toLowerCase()
  if (!email) {
    errors.push({ field: 'email', message: 'Email address is required.' })
  } else if (email.length > MAX_EMAIL) {
    errors.push({ field: 'email', message: `Email must be ${MAX_EMAIL} characters or fewer.` })
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address.' })
  }

  // ── Phone ─────────────────────────────────────────────────────────────────
  const rawPhone = (raw.phone ?? '').trim()
  if (!rawPhone) {
    errors.push({ field: 'phone', message: 'Phone number is required.' })
  } else if (rawPhone.length > MAX_PHONE) {
    errors.push({ field: 'phone', message: `Phone must be ${MAX_PHONE} characters or fewer.` })
  } else if (rawPhone.replace(/\D/g, '').length < MIN_PHONE_DIGITS) {
    errors.push({ field: 'phone', message: 'Please enter a valid phone number (at least 7 digits).' })
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    errors: [],
    normalized: { name, email, phone: normalizePhone(rawPhone) },
  }
}
