import { findBarIndexByTs } from '../data/binary-search'
import type { PriceProjection } from '../data/price-projection'
import type { ChartBar } from '../../types/data'
import type { PrimitiveCoordinateHelpers } from '../../types/primitives'
import type { ChartViewport } from '../../types/viewport'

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
): PrimitiveCoordinateHelpers => {
  const total = viewport.endIndex - viewport.startIndex + 1

  return {
    priceToY: projection.toY,

    indexToX: (index: number): number => {
      const relative = index - viewport.startIndex + 0.5
      return (relative / total) * plotWidth
    },

    timeToX: (ts: number): number | null => {
      const index = findBarIndexByTs(bars, ts)
      // findBarIndexByTs returns nearest index for non-empty arrays,
      // so we must verify the exact timestamp matches
      if (index < 0 || !bars[index] || bars[index].ts !== ts) return null
      const relative = index - viewport.startIndex + 0.5
      return (relative / total) * plotWidth
    },

    yToPrice: projection.toPrice,

    xToIndex: (x: number): number => {
      return Math.floor((x / plotWidth) * total + viewport.startIndex)
    },
  }
}
