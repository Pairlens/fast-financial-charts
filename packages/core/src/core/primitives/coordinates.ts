import { slotAtTime } from '../data/time-axis'
import { viewportSpan } from '../data/viewport-slicer'
import type { PriceProjection } from '../data/price-projection'
import type { ChartBar } from '../../types/data'
import type { PrimitiveCoordinateHelpers } from '../../types/primitives'
import type { ChartViewport } from '../../types/viewport'

/** The middle of a slot of the time axis. */
const slotToX = (
  viewport: ChartViewport,
  plotWidth: number,
  slot: number,
): number =>
  ((slot - viewport.startIndex + 0.5) / viewportSpan(viewport)) * plotWidth

const xToSlot = (
  viewport: ChartViewport,
  plotWidth: number,
  x: number,
): number =>
  Math.floor((x / plotWidth) * viewportSpan(viewport) + viewport.startIndex)

/**
 * Creates coordinate conversion helpers for primitive renderers.
 * These helpers convert between data space (price, bar index, timestamp)
 * and pixel space (x, y coordinates) within the chart area.
 *
 * `plotWidth` and the projection's height are *plot area* dimensions: the
 * container minus the price-axis gutter on the right and the time-axis gutter
 * at the bottom. Raw canvas dimensions would put primitives in a different
 * coordinate space than the series they annotate.
 */
export const createCoordinateHelpers = (
  viewport: ChartViewport,
  projection: PriceProjection,
  plotWidth: number,
  bars: Array<ChartBar>,
): PrimitiveCoordinateHelpers => ({
  priceToY: projection.toY,

  indexToX: (index) => slotToX(viewport, plotWidth, index),

  timeToX: (ts) => {
    if (bars.length === 0) return null
    const slot = slotAtTime(bars, ts)
    // Among the bars only a bar that is there has a place. After the last one
    // every time has the place of the bar that will hold it.
    if (slot < bars.length && bars[slot]?.ts !== ts) return null
    return slotToX(viewport, plotWidth, slot)
  },

  yToPrice: projection.toPrice,

  xToIndex: (x) => xToSlot(viewport, plotWidth, x),
})

/**
 * The same helpers for a custom series, whose bars are not the bars of the
 * chart. An index is one of its own bars and lands where its time is, so a
 * series with a gap or with less history stands under the right candles.
 */
export const createSeriesCoordinateHelpers = (
  viewport: ChartViewport,
  projection: PriceProjection,
  plotWidth: number,
  chartBars: Array<ChartBar>,
  seriesBars: ReadonlyArray<{ ts: number }>,
): PrimitiveCoordinateHelpers => {
  const timeToX = (ts: number): number =>
    slotToX(viewport, plotWidth, slotAtTime(chartBars, ts))
  const last = seriesBars.length - 1

  return {
    priceToY: projection.toY,

    indexToX: (index) => {
      // Half an index is half a slot, also next to a gap: it is how a renderer
      // asks for the edges of a bar.
      const bar = Math.max(0, Math.min(last, Math.round(index)))
      const slots = (index - bar) / viewportSpan(viewport)
      return timeToX(seriesBars[bar].ts) + slots * plotWidth
    },

    timeToX,

    yToPrice: projection.toPrice,

    xToIndex: (x) => {
      const slot = xToSlot(viewport, plotWidth, x)
      let lo = 0
      let hi = last
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (slotAtTime(chartBars, seriesBars[mid].ts) <= slot) lo = mid + 1
        else hi = mid - 1
      }
      return Math.max(0, hi)
    },
  }
}
