import type { ChartBar, NumericRange } from '../../types'
import type { PriceScaleMode } from '../../types/viewport'

/**
 * What the logarithm of a price at or below zero is taken of. Low enough for a
 * token with fifteen zeros behind the point, and a number the GPU can hold.
 */
export const SMALLEST_LOG_PRICE = 1e-18

export const logOfPrice = (price: number): number =>
  Math.log(Math.max(SMALLEST_LOG_PRICE, price))

/**
 * Whether a range has a height, measured against its own numbers. A fixed
 * smallest distance would call every range of a token that costs
 * 0.000000000004 flat.
 */
export const hasSpread = (range: NumericRange): boolean => {
  const { min, max } = range
  if (!Number.isFinite(min) || !Number.isFinite(max)) return false
  return Math.abs(max - min) > Math.max(Math.abs(min), Math.abs(max)) * 1e-12
}

export const toSafeRange = (range: NumericRange): NumericRange =>
  hasSpread(range) ? range : { min: 0, max: 1 }

/** Room above and below. A price that never moved gets the middle of the plot. */
export const padRange = (range: NumericRange, paddingRatio: number): NumericRange => {
  const { min, max } = range
  const padding = hasSpread(range)
    ? (max - min) * paddingRatio
    : Math.abs(max) * 0.01 || 1
  return { min: min - padding, max: max + padding }
}

const lowsAndHighs = (
  bars: Array<ChartBar>,
  aboveZero = false,
): NumericRange | null => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const bar of bars) {
    if (!aboveZero || bar.low > 0) min = Math.min(min, bar.low)
    max = Math.max(max, bar.high)
  }

  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null
}

export const computePriceRange = (
  bars: Array<ChartBar>,
  paddingRatio = 0.05,
): NumericRange => {
  const range = lowsAndHighs(bars)
  return range ? padRange(range, paddingRatio) : { min: 0, max: 1 }
}

/**
 * Compute price range adjusted for the active price scale mode.
 * For percentage/indexed modes, the range is in the units of the scale, counted
 * from the first bar's close.
 */
export const computePriceRangeForMode = (
  bars: Array<ChartBar>,
  mode: PriceScaleMode,
  paddingRatio = 0.05,
): NumericRange => {
  if (mode === 'normal') {
    return computePriceRange(bars, paddingRatio)
  }

  // A logarithm has no place for a low of zero, so one bad bar does not get to
  // stretch the scale down to it.
  const range = lowsAndHighs(bars, mode === 'logarithmic')

  if (mode === 'logarithmic') {
    // The padding is a share of what is drawn, and that is the logarithm. A
    // share of the prices ends below zero once they span enough.
    if (range && range.min > 0 && hasSpread(range)) {
      const padding = Math.log(range.max / range.min) * paddingRatio
      return {
        min: range.min * Math.exp(-padding),
        max: range.max * Math.exp(padding),
      }
    }
    return computePriceRange(bars, paddingRatio)
  }

  const basePrice = bars[0]?.close ?? 0
  if (!range || basePrice === 0) {
    return mode === 'percentage' ? { min: -1, max: 1 } : { min: 99, max: 101 }
  }

  return padRange(
    {
      min: transformPriceForMode(range.min, basePrice, mode),
      max: transformPriceForMode(range.max, basePrice, mode),
    },
    paddingRatio,
  )
}

/**
 * Transform a raw price value to the target price scale mode's coordinate space.
 * For normal/log: identity (returns the raw price).
 * For percentage: returns the percentage change from basePrice.
 * For indexedTo100: returns the indexed value (basePrice = 100).
 */
export const transformPriceForMode = (
  price: number,
  basePrice: number,
  mode: PriceScaleMode,
): number => {
  if (mode === 'normal' || mode === 'logarithmic') {
    return price
  }

  if (basePrice === 0) {
    return mode === 'percentage' ? 0 : 100
  }

  if (mode === 'percentage') {
    return ((price - basePrice) / basePrice) * 100
  }

  // indexedTo100
  return (price / basePrice) * 100
}

export const computeNumericRange = (
  values: Array<number>,
  fallback: NumericRange,
  paddingRatio = 0.08,
): NumericRange => {
  if (values.length === 0) {
    return fallback
  }

  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const value of values) {
    if (!Number.isFinite(value)) {
      continue
    }

    min = Math.min(min, value)
    max = Math.max(max, value)
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return fallback
  }

  if (max <= min) {
    return {
      min: min - 1,
      max: max + 1,
    }
  }

  const spread = max - min

  return {
    min: min - spread * paddingRatio,
    max: max + spread * paddingRatio,
  }
}

export const valueToY = (
  value: number,
  range: NumericRange,
  height: number,
): number => {
  const safe = toSafeRange(range)
  const ratio = (value - safe.min) / (safe.max - safe.min)
  const clamped = Math.max(0, Math.min(1, ratio))
  return height - clamped * height
}

export type ScaleMargins = { top: number; bottom: number }

/**
 * Expand a price range to account for scale margins, and optionally invert.
 * Margins are ratios (0–0.5) of chart height reserved at top/bottom.
 * This makes the data occupy only the middle portion of the chart. On a
 * logarithmic scale the height is a logarithm, and so are the margins.
 * When inverted, the range is flipped (min > max) so higher prices appear at the bottom.
 */
export const expandRangeForMargins = (
  range: NumericRange,
  margins?: ScaleMargins,
  inverted?: boolean,
  mode: PriceScaleMode = 'normal',
): NumericRange => {
  let result = range

  if (margins) {
    const topRatio = Math.max(0, Math.min(0.5, margins.top))
    const bottomRatio = Math.max(0, Math.min(0.5, margins.bottom))

    if (topRatio !== 0 || bottomRatio !== 0) {
      const usable = Math.max(0.1, 1 - topRatio - bottomRatio)

      if (mode === 'logarithmic' && range.min > 0) {
        const spread = Math.log(range.max / range.min)
        result = {
          min: range.min * Math.exp(-spread * (bottomRatio / usable)),
          max: range.max * Math.exp(spread * (topRatio / usable)),
        }
      } else {
        const spread = range.max - range.min
        result = {
          min: range.min - spread * (bottomRatio / usable),
          max: range.max + spread * (topRatio / usable),
        }
      }
    }
  }

  if (inverted) {
    return { min: result.max, max: result.min }
  }

  return result
}

/**
 * Inverse-transform a display value back to raw price.
 * For normal/log: identity.
 * For percentage: converts back from % change.
 * For indexedTo100: converts back from indexed value.
 */
export const inversePriceForMode = (
  displayValue: number,
  basePrice: number,
  mode: PriceScaleMode,
): number => {
  if (mode === 'normal' || mode === 'logarithmic') {
    return displayValue
  }

  if (basePrice === 0) {
    return 0
  }

  if (mode === 'percentage') {
    return basePrice * (1 + displayValue / 100)
  }

  // indexedTo100
  return (displayValue / 100) * basePrice
}
