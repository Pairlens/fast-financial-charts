import { slotAtTime, timeAtSlot } from '../data/time-axis'
import { slotAtRatio, viewportSpan } from '../data/viewport-slicer'
import type {
  ChartBar,
  ChartViewport,
  DrawingObject,
  DrawingPoint,
} from '../../types'
import type { PriceProjection } from '../data/price-projection'

export type DrawingTransformContext = {
  bars: Array<ChartBar>
  viewport: ChartViewport
  /** Plot width, without the price axis. */
  width: number
  projection: PriceProjection
}

/** The middle of the slot a moment is in, whether there is a bar or not. */
export const toXFromTs = (
  ts: number,
  {
    bars,
    viewport,
    width,
  }: Pick<DrawingTransformContext, 'bars' | 'viewport' | 'width'>,
): number =>
  ((slotAtTime(bars, ts) - viewport.startIndex + 0.5) /
    viewportSpan(viewport)) *
  width

/**
 * Where a moment is inside its bar, from the middle of that one to the middle
 * of the next. A line drawn by hand would go up and down in steps without it.
 */
export const toXInsideBar = (
  ts: number,
  {
    bars,
    viewport,
    width,
  }: Pick<DrawingTransformContext, 'bars' | 'viewport' | 'width'>,
): number => {
  const slot = Math.floor(slotAtTime(bars, ts))
  const opens = timeAtSlot(bars, slot)
  const next = timeAtSlot(bars, slot + 1)
  const share = next > opens ? Math.min(1, (ts - opens) / (next - opens)) : 0
  return (
    ((slot + share - viewport.startIndex + 0.5) / viewportSpan(viewport)) *
    width
  )
}

/** The way back from {@link toXInsideBar}. */
export const timeInsideBar = (
  x: number,
  {
    bars,
    viewport,
    width,
  }: Pick<DrawingTransformContext, 'bars' | 'viewport' | 'width'>,
): number => {
  const at =
    viewport.startIndex + (x / Math.max(1, width)) * viewportSpan(viewport) - 0.5
  const slot = Math.max(0, Math.floor(at))
  const opens = timeAtSlot(bars, slot)
  const share = Math.max(0, at - slot)
  return Math.round(opens + share * (timeAtSlot(bars, slot + 1) - opens))
}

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
  const slot = Math.max(
    0,
    slotAtRatio(context.viewport, x / Math.max(1, context.width)),
  )
  const bar = context.bars[slot]

  let price = context.projection.toPrice(y)

  // Snap to nearest OHLC value when enabled. The time to come has none.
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
    ts: timeAtSlot(context.bars, slot),
    price,
  }
}

/** Bars from one moment to another, those that are still to come included. */
export const barsBetween = (
  bars: Array<ChartBar>,
  from: number,
  to: number,
): number => Math.abs(Math.round(slotAtTime(bars, to) - slotAtTime(bars, from)))

/** A moment some bars later, or earlier. */
export const moveTime = (bars: Array<ChartBar>, ts: number, slots: number): number => {
  const from = slotAtTime(bars, ts)
  const opens = timeAtSlot(bars, from + slots)
  // An anchor from a finer timeframe keeps its place inside the bar.
  const moved = opens + ts - timeAtSlot(bars, from)
  return slotAtTime(bars, moved) === from + slots ? moved : opens
}

/**
 * A drawing that was moved along the time axis keeps its shape: every anchor
 * goes the same number of bars. The same number of hours would leave the end of
 * a line in a weekend, or in the night of a stock.
 */
export const keepShape = (
  original: DrawingObject,
  moved: DrawingObject,
  from: DrawingPoint,
  to: DrawingPoint,
  bars: Array<ChartBar>,
): DrawingObject => {
  const deltaTs = to.ts - from.ts
  if (deltaTs === 0 || bars.length === 0) return moved
  const slots = slotAtTime(bars, to.ts) - slotAtTime(bars, from.ts)
  const place = (before: number, after: number): number =>
    after === before + deltaTs ? moveTime(bars, before, slots) : after

  const next = { ...moved } as Record<string, unknown>
  const was = original as unknown as Record<string, unknown>
  if (typeof next.ts === 'number' && typeof was.ts === 'number') {
    next.ts = place(was.ts, next.ts)
  }
  if (next.point && was.point) {
    const point = next.point as DrawingPoint
    next.point = { ...point, ts: place((was.point as DrawingPoint).ts, point.ts) }
  }
  if (Array.isArray(next.points) && Array.isArray(was.points)) {
    const before = was.points as Array<DrawingPoint>
    next.points = (next.points as Array<DrawingPoint>).map((point, index) =>
      before[index]
        ? { ...point, ts: place(before[index].ts, point.ts) }
        : point,
    )
  }
  return next as unknown as DrawingObject
}
