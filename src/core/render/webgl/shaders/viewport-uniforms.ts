import { createPriceProjection } from '../../../data/price-projection'
import { logOfPrice } from '../../../data/scales'
import type { PriceFrame } from '../../../data/price-projection'
import type { ChartViewport } from '../../../../types'

/**
 * What a price is in a buffer: its distance from an anchor price, as a
 * logarithm on a logarithmic scale.
 *
 * The graphics card counts with seven digits. A bitcoin at 104,321.18 is out of
 * them before the cents, which shows once the plot is a few dollars high. The
 * distance from a price nearby keeps them.
 */
export type ValueScale = {
  log: boolean
  /** The price that is zero in the buffer. */
  anchor: number
  toValue: (price: number) => number
}

export const createValueScale = (log: boolean, anchor: number): ValueScale => {
  if (!log) return { log, anchor, toValue: (price) => price - anchor }
  const zero = logOfPrice(anchor)
  return { log, anchor, toValue: (price) => logOfPrice(price) - zero }
}

/**
 * Where the numbers of a buffer land in clip space:
 *
 *   x = barIndex * xScale + xOffset
 *   y = value * yScale + yOffset
 *
 * Percent and an index around 100 are straight lines through the price too, so
 * they need no words of their own in a shader.
 */
export type ViewportUniforms = {
  xScale: number
  xOffset: number
  yScale: number
  yOffset: number
  /** Half a bar: 80% of its place, and never less than a pixel. */
  halfW: number
  /** The plot in physical pixels. */
  viewportW: number
  viewportH: number
}

export const computeViewportUniforms = (
  viewport: ChartViewport,
  frame: PriceFrame,
  values: ValueScale,
  viewportW: number,
  viewportH: number,
): ViewportUniforms => {
  const total = Math.max(1, viewport.endIndex - viewport.startIndex + 1)
  const xScale = 2 / total

  // Clip space is a plot two units high, counted from its middle.
  const plot = createPriceProjection(frame, 2)

  return {
    xScale,
    xOffset: (-viewport.startIndex + 0.5) * xScale - 1,
    yScale: 2 * plot.sharePerUnit,
    yOffset: 1 - plot.toY(values.anchor),
    halfW: Math.max(1 / Math.max(1, viewportW), 0.8 / total),
    viewportW,
    viewportH,
  }
}
