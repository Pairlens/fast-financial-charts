import {
  inversePriceForMode,
  logOfPrice,
  toSafeRange,
  transformPriceForMode,
} from './scales'
import type { NumericRange } from '../../types'
import type { PriceScaleMode } from '../../types/viewport'

/**
 * What the price pass drew the series against. Everything else that puts a
 * price on the plot reads it from here.
 */
export type PriceFrame = {
  /**
   * The range from the bottom to the top of the plot, in the units of the
   * scale: prices, percent, or an index around 100. `min` is above `max` on an
   * inverted scale.
   */
  range: NumericRange
  mode: PriceScaleMode
  /** The price that is 0% or 100: the first visible close. */
  basePrice: number
}

/**
 * The one place that knows where a price is on the plot.
 *
 * Nothing here is clamped to the plot. A line that leaves the visible range has
 * to leave it at its own angle; whoever draws clips to the plot or skips what
 * is outside.
 */
export type PriceProjection = PriceFrame & {
  /** Plot height in CSS pixels, without the time axis. */
  height: number
  /** Pixels from the top of the plot to a price. */
  toY: (price: number) => number
  /** The price at a distance from the top of the plot. */
  toPrice: (y: number) => number
  /** The number the axis shows for a price: the price, percent or index. */
  toScale: (price: number) => number
  /** The number the axis shows at a distance from the top of the plot. */
  scaleAt: (y: number) => number
  /**
   * How much of the plot a price that is one higher takes, as a share of its
   * height. On a logarithmic scale it is for one more of the logarithm.
   */
  sharePerUnit: number
}

export const createPriceProjection = (
  frame: PriceFrame,
  height: number,
): PriceProjection => {
  const { mode, basePrice } = frame
  const plotHeight = Math.max(1, height)
  const { min, max } = toSafeRange(frame.range)
  const isLog = mode === 'logarithmic'

  const bottom = isLog ? logOfPrice(min) : min
  const top = isLog ? logOfPrice(max) : max
  const spread = top === bottom ? 1 : top - bottom

  const toScale = (price: number): number =>
    transformPriceForMode(price, basePrice, mode)

  const scaleAt = (y: number): number => {
    const value = bottom + (1 - y / plotHeight) * spread
    return isLog ? Math.exp(value) : value
  }

  return {
    ...frame,
    height: plotHeight,
    toScale,
    scaleAt,
    toY: (price) => {
      const value = toScale(price)
      const position = ((isLog ? logOfPrice(value) : value) - bottom) / spread
      return (1 - position) * plotHeight
    },
    toPrice: (y) => inversePriceForMode(scaleAt(y), basePrice, mode),
    sharePerUnit: isLog ? 1 / spread : (toScale(1) - toScale(0)) / spread,
  }
}

/** Whether a height is on the plot. */
export const isOnPlot = (y: number, projection: PriceProjection): boolean =>
  y >= 0 && y <= projection.height
