import { findBarIndexByTs } from '../data/binary-search'
import { barIndexAtRatio, viewportSpan } from '../data/viewport-slicer'
import type { ChartBar, ChartViewport, DrawingPoint } from '../../types'
import type { PriceProjection } from '../data/price-projection'

export type DrawingTransformContext = {
  bars: Array<ChartBar>
  viewport: ChartViewport
  /** Plot width, without the price axis. */
  width: number
  projection: PriceProjection
}

/**
 * Where a moment is, counted in bars. Before the first loaded bar and after the
 * last one it goes on at the average distance between bars: an anchor that is
 * not loaded is still where it is, and a line through it keeps its angle.
 */
const barPositionOf = (ts: number, bars: Array<ChartBar>): number => {
  const last = bars.length - 1
  if (last > 0) {
    const step = (bars[last].ts - bars[0].ts) / last
    if (step > 0) {
      if (ts < bars[0].ts) return (ts - bars[0].ts) / step
      if (ts > bars[last].ts) return last + (ts - bars[last].ts) / step
    }
  }
  return findBarIndexByTs(bars, ts)
}

export const toXFromTs = (
  ts: number,
  { bars, viewport, width }: DrawingTransformContext,
): number =>
  ((barPositionOf(ts, bars) - viewport.startIndex + 0.5) /
    viewportSpan(viewport)) *
  width

export const toYFromPrice = (
  price: number,
  context: DrawingTransformContext,
): number => context.projection.toY(price)

export const toDrawingPoint = (
  x: number,
  y: number,
  context: DrawingTransformContext,
  snap = false,
): DrawingPoint => {
  const ratio = Math.max(0, Math.min(1, x / Math.max(1, context.width)))
  const barIndex = barIndexAtRatio(context.viewport, ratio, context.bars.length)
  const bar = context.bars[barIndex] ?? context.bars[context.bars.length - 1]

  let price = context.projection.toPrice(y)

  // Snap to nearest OHLC value when enabled
  if (snap && bar) {
    const ohlc = [bar.open, bar.high, bar.low, bar.close]
    let bestDist = Number.POSITIVE_INFINITY
    for (const candidate of ohlc) {
      const dist = Math.abs(candidate - price)
      if (dist < bestDist) {
        bestDist = dist
        price = candidate
      }
    }
  }

  return {
    ts: bar?.ts ?? 0,
    price,
  }
}
