export type TenureUnit = 'years' | 'months'

export interface LoanInput {
  principal: number
  annualRate: number
  months: number
}

export interface EmiResult {
  emi: number
  totalInterest: number
  totalPayable: number
}

export const LIMITS = {
  amount: { min: 1_000, max: 100_000_000 },
  rate: { min: 0, max: 30 },
  tenure: {
    years: { min: 1, max: 30 },
    months: { min: 1, max: 360 },
  },
} as const

/**
 * Standard reducing-balance EMI:
 *   EMI = P · r · (1 + r)^n / ((1 + r)^n − 1)
 * where r is the monthly rate. A 0% loan has no interest component,
 * so the formula would divide by zero; it falls back to P / n.
 */
export function calculateEmi({ principal, annualRate, months }: LoanInput): EmiResult {
  const r = annualRate / 12 / 100
  let emi: number

  if (r === 0) {
    emi = principal / months
  } else {
    const growth = (1 + r) ** months
    emi = (principal * r * growth) / (growth - 1)
  }

  const totalPayable = emi * months
  return { emi, totalPayable, totalInterest: totalPayable - principal }
}

export function toMonths(tenure: number, unit: TenureUnit): number {
  return unit === 'years' ? tenure * 12 : tenure
}

// ---------------------------------------------------------------------------
// Input filters: return the cleaned value, or null to reject the keystroke.
// Rejecting (instead of stripping) keeps the caret where the user left it.
// ---------------------------------------------------------------------------

const MAX_AMOUNT_DIGITS = String(LIMITS.amount.max).length

export function cleanAmount(input: string): string | null {
  const raw = input.replace(/[,\s]/g, '')
  if (!/^\d*$/.test(raw) || raw.length > MAX_AMOUNT_DIGITS) return null
  return raw.replace(/^0+(?=\d)/, '')
}

export function cleanRate(input: string): string | null {
  const raw = input.trim()
  return /^\d{0,2}(\.\d{0,2})?$/.test(raw) ? raw : null
}

export function cleanTenure(input: string): string | null {
  const raw = input.trim()
  if (!/^\d{0,3}$/.test(raw)) return null
  return raw.replace(/^0+(?=\d)/, '')
}

// ---------------------------------------------------------------------------
// Validation: a message for the user, or null when the value is fine.
// ---------------------------------------------------------------------------

export function validateAmount(raw: string, format: (n: number) => string): string | null {
  if (raw === '') return 'Enter the loan amount.'
  const n = Number(raw)
  if (n < LIMITS.amount.min) return `Amount should be at least ${format(LIMITS.amount.min)}.`
  if (n > LIMITS.amount.max) return `Amount can't be more than ${format(LIMITS.amount.max)}.`
  return null
}

export function validateRate(raw: string): string | null {
  if (raw === '') return 'Enter the annual interest rate.'
  if (raw === '.') return 'That doesn’t look like a rate.'
  const n = Number(raw)
  if (n > LIMITS.rate.max) return `Rate can't be more than ${LIMITS.rate.max}%.`
  return null
}

export function validateTenure(raw: string, unit: TenureUnit): string | null {
  if (raw === '') return 'Enter how long the loan runs.'
  const n = Number(raw)
  const { min, max } = LIMITS.tenure[unit]
  if (n < min) return `Tenure should be at least ${min} ${unit === 'years' ? 'year' : 'month'}.`
  if (n > max) return `Tenure can't be more than ${max} ${unit}.`
  return null
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function moneyFormatter(currency = 'INR', locale = 'en-IN') {
  const fmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  })
  return (n: number) => fmt.format(Math.round(n))
}

export function groupDigits(raw: string, locale = 'en-IN'): string {
  return raw === '' ? '' : Number(raw).toLocaleString(locale)
}

export function describeTenure(months: number): string {
  const y = Math.floor(months / 12)
  const m = months % 12
  const parts: string[] = []
  if (y) parts.push(`${y} ${y === 1 ? 'year' : 'years'}`)
  if (m) parts.push(`${m} ${m === 1 ? 'month' : 'months'}`)
  return parts.join(' ')
}
