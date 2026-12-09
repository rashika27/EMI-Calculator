import { useId, useMemo, useReducer, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'
import {
  LIMITS,
  calculateEmi,
  cleanAmount,
  cleanRate,
  cleanTenure,
  describeTenure,
  groupDigits,
  moneyFormatter,
  toMonths,
  validateAmount,
  validateRate,
  validateTenure,
  type EmiResult,
  type TenureUnit,
} from './lib/emi'
import './emi-calculator.css'

type Field = 'amount' | 'rate' | 'tenure'
type Values = Record<Field, string>

interface LoanResult extends EmiResult {
  principal: number
  months: number
}

interface State {
  values: Values
  touched: Record<Field, boolean>
  unit: TenureUnit
  /** The most recent figures for inputs that passed validation. */
  lastValid: LoanResult | null
}

type Action =
  | { type: 'change'; field: Field; value: string }
  | { type: 'blur'; field: Field }
  | { type: 'unit'; unit: TenureUnit }

/** Runs the existing validators and, only if all pass, the EMI calculation. */
function resultFor(values: Values, unit: TenureUnit): LoanResult | null {
  const invalid =
    validateAmount(values.amount, String) ||
    validateRate(values.rate) ||
    validateTenure(values.tenure, unit)
  if (invalid) return null
  const principal = Number(values.amount)
  const months = toMonths(Number(values.tenure), unit)
  return { principal, months, ...calculateEmi({ principal, annualRate: Number(values.rate), months }) }
}

function withValues(state: State, values: Values, unit = state.unit): State {
  const result = resultFor(values, unit)
  return { ...state, values, unit, lastValid: result ?? state.lastValid }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'change':
      return withValues(state, { ...state.values, [action.field]: action.value })
    case 'blur':
      return { ...state, touched: { ...state.touched, [action.field]: true } }
    case 'unit': {
      if (action.unit === state.unit) return state
      // Carry the tenure over so "5 years" becomes "60 months", not "5 months".
      const current = Number(state.values.tenure)
      let tenure = state.values.tenure
      if (tenure !== '' && current > 0) {
        tenure =
          action.unit === 'months'
            ? String(current * 12)
            : String(Math.max(1, Math.round(current / 12)))
      }
      return withValues(state, { ...state.values, tenure }, action.unit)
    }
  }
}

// ---------------------------------------------------------------------------
// Slider mapping. The amount slider is logarithmic: a linear track from
// ₹1,000 to ₹10 crore would move about ₹3 lakh per pixel, making every
// everyday loan size a single twitch at the far left.
// ---------------------------------------------------------------------------

const AMOUNT_STEPS = 1000
const AMOUNT_SPAN = Math.log(LIMITS.amount.max / LIMITS.amount.min)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

function amountToPos(amount: number): number {
  const a = clamp(amount || LIMITS.amount.min, LIMITS.amount.min, LIMITS.amount.max)
  return Math.round((Math.log(a / LIMITS.amount.min) / AMOUNT_SPAN) * AMOUNT_STEPS)
}

/** Rounding unit for three significant figures: 10,000 at ₹12 lakh. */
const roundUnit = (n: number) => 10 ** Math.max(0, Math.floor(Math.log10(n)) - 2)

function posToAmount(pos: number): number {
  const raw = LIMITS.amount.min * Math.exp((pos / AMOUNT_STEPS) * AMOUNT_SPAN)
  // Snap to round numbers: 12,30,000 rather than 12,28,374.
  const unit = roundUnit(raw)
  return clamp(Math.round(raw / unit) * unit, LIMITS.amount.min, LIMITS.amount.max)
}

/**
 * Amount for a slider move from `current` to `pos`. If rounding would land
 * back on the same figure (or go the wrong way), step to the next round
 * number instead, so arrow keys always move the value.
 */
function slideAmount(current: number, fromPos: number, pos: number): number {
  const next = posToAmount(pos)
  const dir = Math.sign(pos - fromPos)
  if (dir === 0 || Math.sign(next - current) === dir) return next
  const unit = roundUnit(current)
  const stepped = dir > 0
    ? (Math.floor(current / unit) + 1) * unit
    : (Math.ceil(current / unit) - 1) * unit
  return clamp(stepped, LIMITS.amount.min, LIMITS.amount.max)
}

export interface EmiCalculatorProps {
  defaultAmount?: number
  defaultRate?: number
  defaultTenure?: number
  defaultTenureUnit?: TenureUnit
}

export function EmiCalculator({
  defaultAmount = 1_000_000,
  defaultRate = 10,
  defaultTenure = 60,
  defaultTenureUnit = 'months',
}: EmiCalculatorProps) {
  const [state, dispatch] = useReducer(reducer, null, () => {
    const values: Values = {
      amount: String(defaultAmount),
      rate: String(defaultRate),
      tenure: String(defaultTenure),
    }
    return {
      values,
      touched: { amount: false, rate: false, tenure: false },
      unit: defaultTenureUnit,
      lastValid: resultFor(values, defaultTenureUnit),
    }
  })

  const { values, touched, unit, lastValid } = state
  const baseId = useId()

  // Whole rupees for range labels and validation messages.
  const money = useMemo(() => moneyFormatter('INR', 'en-IN'), [])
  // Results use the full INR currency format, paise included.
  const inr = useMemo(
    () => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }),
    [],
  )

  const errors: Record<Field, string | null> = {
    amount: validateAmount(values.amount, money),
    rate: validateRate(values.rate),
    tenure: validateTenure(values.tenure, unit),
  }

  const live = useMemo(() => resultFor(values, unit), [values, unit])
  const result = live ?? lastValid
  const isHolding = live === null && lastValid !== null

  const typed = (field: Field, clean: (v: string) => string | null) =>
    (e: ChangeEvent<HTMLInputElement>) => {
      const next = clean(e.target.value)
      if (next !== null) dispatch({ type: 'change', field, value: next })
    }
  const slid = (field: Field, toValue: (n: number) => string) =>
    (e: ChangeEvent<HTMLInputElement>) =>
      dispatch({ type: 'change', field, value: toValue(Number(e.target.value)) })

  const blur = (field: Field) => () => dispatch({ type: 'blur', field })
  const shownError = (field: Field) => (touched[field] ? errors[field] : null)

  const amountPos = amountToPos(Number(values.amount))
  const rateNum = clamp(Number(values.rate) || 0, LIMITS.rate.min, LIMITS.rate.max)
  const tenureLimits = LIMITS.tenure[unit]
  const tenureNum = clamp(Number(values.tenure) || tenureLimits.min, tenureLimits.min, tenureLimits.max)
  const unitShort = unit === 'months' ? 'mo' : 'yr'

  const principalShare = result ? (result.principal / result.totalPayable) * 100 : 0

  return (
    <section className="emi" aria-labelledby={`${baseId}-title`}>
      <header className="emi-intro">
        <h1 id={`${baseId}-title`} className="emi-title">EMI Calculator</h1>
        <p className="emi-subtitle">
          See your monthly instalment and the total interest on a loan. Type a value or drag
          the slider; the figures update as you go.
        </p>
      </header>

      <div className="emi-card">
        <form className="emi-form" noValidate onSubmit={(e) => e.preventDefault()}>
          <Field
            id={`${baseId}-amount`}
            label="Loan amount"
            error={shownError('amount')}
            prefix="₹"
            value={groupDigits(values.amount)}
            onChange={typed('amount', cleanAmount)}
            onBlur={blur('amount')}
            inputMode="numeric"
            slider={{
              min: 0,
              max: AMOUNT_STEPS,
              step: 1,
              value: amountPos,
              fill: amountPos / AMOUNT_STEPS,
              valueText: money(
                clamp(Number(values.amount) || LIMITS.amount.min, LIMITS.amount.min, LIMITS.amount.max),
              ),
              onChange: slid('amount', (pos) =>
                String(slideAmount(Number(values.amount) || LIMITS.amount.min, amountPos, pos)),
              ),
            }}
            scale={[money(LIMITS.amount.min), `₹${LIMITS.amount.max / 1e7} crore`]}
          />

          <Field
            id={`${baseId}-rate`}
            label="Interest rate (per year)"
            error={shownError('rate')}
            suffix="%"
            value={values.rate}
            onChange={typed('rate', cleanRate)}
            onBlur={blur('rate')}
            inputMode="decimal"
            slider={{
              min: LIMITS.rate.min,
              max: LIMITS.rate.max,
              step: 0.05,
              value: rateNum,
              fill: rateNum / LIMITS.rate.max,
              valueText: `${rateNum}% per year`,
              onChange: slid('rate', (n) => String(Math.round(n * 100) / 100)),
            }}
            scale={[`${LIMITS.rate.min}%`, `${LIMITS.rate.max}%`]}
          />

          <Field
            id={`${baseId}-tenure`}
            label="Loan tenure"
            error={shownError('tenure')}
            value={values.tenure}
            onChange={typed('tenure', cleanTenure)}
            onBlur={blur('tenure')}
            inputMode="numeric"
            trailing={
              <div className="emi-unit" role="group" aria-label="Tenure unit">
                {(['months', 'years'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    className="emi-unit-btn"
                    aria-pressed={unit === u}
                    onClick={() => dispatch({ type: 'unit', unit: u })}
                  >
                    {u}
                  </button>
                ))}
              </div>
            }
            slider={{
              min: tenureLimits.min,
              max: tenureLimits.max,
              step: 1,
              value: tenureNum,
              fill: (tenureNum - tenureLimits.min) / (tenureLimits.max - tenureLimits.min),
              valueText: `${tenureNum} ${unit}`,
              onChange: slid('tenure', String),
            }}
            scale={[`${tenureLimits.min} ${unitShort}`, `${tenureLimits.max} ${unitShort}`]}
          />
        </form>

        <div className="emi-result" aria-live="polite" aria-atomic="true">
          {result ? (
            <>
              <p className="emi-result-label">Monthly EMI</p>
              <p className="emi-figure">{inr.format(result.emi)}</p>

              <dl className="emi-totals">
                <div>
                  <dt>Total interest</dt>
                  <dd>{inr.format(result.totalInterest)}</dd>
                </div>
                <div>
                  <dt>Total payable</dt>
                  <dd>{inr.format(result.totalPayable)}</dd>
                </div>
              </dl>

              <div
                className="emi-split"
                role="img"
                aria-label={`Principal ${principalShare.toFixed(0)}%, interest ${(100 - principalShare).toFixed(0)}% of total payable`}
              >
                <span className="emi-split-principal" style={{ width: `${principalShare}%` }} />
              </div>
              <div className="emi-split-legend" aria-hidden="true">
                <span><i className="emi-key emi-key-principal" />Principal {principalShare.toFixed(0)}%</span>
                <span><i className="emi-key emi-key-interest" />Interest {(100 - principalShare).toFixed(0)}%</span>
              </div>

              <p className="emi-note">
                {isHolding
                  ? 'Showing the last valid figures. Correct the highlighted field to update them.'
                  : `Based on ${inr.format(result.principal)} over ${describeTenure(result.months)}.`}
              </p>
            </>
          ) : (
            <p className="emi-placeholder">
              Enter a loan amount, rate and tenure to see your monthly EMI.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

interface SliderProps {
  min: number
  max: number
  step: number
  value: number
  /** 0–1, how much of the track to colour in. */
  fill: number
  valueText: string
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
}

interface FieldProps {
  id: string
  label: string
  error: string | null
  value: string
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
  onBlur: () => void
  inputMode: 'numeric' | 'decimal'
  slider: SliderProps
  scale: [string, string]
  prefix?: string
  suffix?: string
  trailing?: ReactNode
}

function Field({
  id,
  label,
  error,
  value,
  onChange,
  onBlur,
  inputMode,
  slider,
  scale,
  prefix,
  suffix,
  trailing,
}: FieldProps) {
  const labelId = `${id}-label`
  const scaleId = `${id}-scale`
  const errorId = `${id}-error`

  return (
    <div className={`emi-field${error ? ' is-invalid' : ''}`}>
      <label id={labelId} htmlFor={id} className="emi-label">{label}</label>
      <div className="emi-control">
        {prefix && <span className="emi-affix" aria-hidden="true">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errorId} ${scaleId}` : scaleId}
        />
        {suffix && <span className="emi-affix" aria-hidden="true">{suffix}</span>}
        {trailing}
      </div>

      <input
        type="range"
        className="emi-range"
        min={slider.min}
        max={slider.max}
        step={slider.step}
        value={slider.value}
        onChange={slider.onChange}
        aria-labelledby={labelId}
        aria-valuetext={slider.valueText}
        style={{ '--fill': `${(slider.fill * 100).toFixed(2)}%` } as CSSProperties}
      />
      <div id={scaleId} className="emi-scale">
        <span>{scale[0]}</span>
        <span className="emi-sr">to</span>
        <span>{scale[1]}</span>
      </div>

      {error && (
        <p id={errorId} className="emi-error" role="alert">{error}</p>
      )}
    </div>
  )
}

export default EmiCalculator
