// Phone number normalization for Ugandan mobile money numbers.
//
// Normalizes various input formats to the canonical international format:
//   256712345678 (12 digits, no +)
//
// Accepted inputs:
//   0701234567       → 256701234567  (local, leading 0)
//   +256701234567    → 256701234567  (international with +)
//   256701234567     → 256701234567  (already normalized)
//   256 701 234 567  → 256701234567  (with spaces)
//   +256 701 234 567 → 256701234567  (with + and spaces)
//
// Returns null if the number can't be normalized (too short, invalid format).

export function normalizePhone(input: string): string | null {
  if (!input) return null

  // Remove all whitespace, dashes, parentheses
  let phone = input.replace(/[\s\-()]/g, '')

  // Remove leading +
  if (phone.startsWith('+')) {
    phone = phone.slice(1)
  }

  // Remove leading 00 (international prefix)
  if (phone.startsWith('00')) {
    phone = phone.slice(2)
  }

  // If starts with 0 (local Ugandan format), replace with 256
  if (phone.startsWith('0')) {
    phone = '256' + phone.slice(1)
  }

  // Validate: Ugandan numbers should be 12 digits starting with 256
  // 256 7XX XXX XXX (mobile) or 256 4XX XXX XXX (landline)
  if (!/^256\d{9}$/.test(phone)) {
    return null
  }

  return phone
}

// Format a normalized phone number for display.
//   256701234567 → +256 701 234 567
export function formatPhone(normalized: string): string {
  if (!normalized || normalized.length !== 12) return normalized
  const cc = normalized.slice(0, 3) // 256
  const p1 = normalized.slice(3, 6) // 701
  const p2 = normalized.slice(6, 9) // 234
  const p3 = normalized.slice(9, 12) // 567
  return `+${cc} ${p1} ${p2} ${p3}`
}
