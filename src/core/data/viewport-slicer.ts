import type { ChartBar, ChartViewport, ChartViewportPreset } from '../../types'

export type ClampViewportOptions = {
  /** Number of extra virtual bars after the last real bar */
  rightOffset?: number
  /** Prevent scrolling before the first bar (maintains span by shifting) */
  fixLeftEdge?: boolean
  /** Prevent scrolling past the last bar + rightOffset (maintains span by shifting) */
  fixRightEdge?: boolean
  /**
   * The furthest slot the window may end at, for somebody who scrolls into the
   * time to come. Without it that is the last bar + rightOffset.
   */
  furthest?: number
}

/** However far somebody scrolls, this many bars stay in view. */
const BARS_IN_VIEW = 2

export const clampViewport = (
  viewport: ChartViewport,
  barsLength: number,
  minBars: number,
  options?: ClampViewportOptions,
): ChartViewport => {
  if (barsLength <= 0) {
    return { startIndex: 0, endIndex: 0 }
  }

  const safeMinBars = Math.max(2, minBars)
  const rightOffset = options?.rightOffset ?? 0
  const restIndex = barsLength - 1 + rightOffset
  const maxIndex = options?.fixRightEdge
    ? restIndex
    : Math.max(restIndex, options?.furthest ?? restIndex)

  let start = Math.max(0, viewport.startIndex)
  let end = Math.min(maxIndex, viewport.endIndex)

  // fixLeftEdge: if the viewport would start before 0, shift it right to keep
  // span. That never uncovers more of the time to come than was asked for.
  if (options?.fixLeftEdge && viewport.startIndex < 0) {
    const shift = -viewport.startIndex
    start = 0
    end = Math.max(end, Math.min(restIndex, viewport.endIndex + shift))
  }

  // fixRightEdge: if the viewport would end beyond maxIndex, shift it left to keep span
  if (options?.fixRightEdge && viewport.endIndex > maxIndex) {
    const shift = viewport.endIndex - maxIndex
    end = maxIndex
    start = Math.max(0, viewport.startIndex - shift)
  }

  // A chart without a single bar on it is a chart somebody lost.
  const lastStart = Math.max(0, barsLength - BARS_IN_VIEW)
  if (start > lastStart) {
    end -= start - lastStart
    start = lastStart
  }

  if (end - start + 1 >= safeMinBars) {
    return {
      startIndex: start,
      endIndex: end,
    }
  }

  const center = (start + end) / 2
  const nextStart = Math.max(0, center - safeMinBars / 2)
  const nextEnd = Math.min(maxIndex, nextStart + safeMinBars - 1)

  return {
    startIndex: Math.max(0, nextEnd - safeMinBars + 1),
    endIndex: nextEnd,
  }
}

/** Visible bar count. Fractional: the viewport is continuous, not a bar count. */
export const viewportSpan = (viewport: ChartViewport): number =>
  Math.max(1, viewport.endIndex - viewport.startIndex + 1)

/**
 * The integer bar range a viewport shows, clamped to the data.
 *
 * Bar `i` occupies index space `[i, i + 1)` and the viewport shows
 * `[startIndex, endIndex + 1)`, so a fractional edge on either side pulls in
 * the bar it cuts through: `floor` on the left, `ceil` on the right. Slicing
 * with the raw floats would drop the partially visible last bar and, for any
 * `bars[viewport.endIndex]` lookup, read `undefined`.
 */
export const visibleBarRange = (
  viewport: ChartViewport,
  barsLength: number,
): { start: number; end: number } => {
  if (barsLength <= 0) return { start: 0, end: -1 }
  const start = Math.max(0, Math.floor(viewport.startIndex))
  const end = Math.min(barsLength - 1, Math.ceil(viewport.endIndex))
  return { start, end }
}

/** Whether bar `index` has any pixel inside the viewport. */
export const isIndexVisible = (
  viewport: ChartViewport,
  index: number,
): boolean =>
  index >= Math.floor(viewport.startIndex) &&
  index <= Math.ceil(viewport.endIndex)

/**
 * The slot of the time axis under a horizontal ratio of the plot (0 = left edge,
 * 1 = right), whether there is a bar in it or not. The inverse of
 * `x = (index - startIndex + 0.5) / span`.
 */
export const slotAtRatio = (viewport: ChartViewport, ratio: number): number => {
  const clamped = Math.max(0, Math.min(1, ratio))
  return Math.floor(viewport.startIndex + clamped * viewportSpan(viewport))
}

/** The bar under a horizontal ratio of the plot, clamped to the data. */
export const barIndexAtRatio = (
  viewport: ChartViewport,
  ratio: number,
  barsLength: number,
): number =>
  Math.max(0, Math.min(barsLength - 1, slotAtRatio(viewport, ratio)))

export const viewportFromPreset = (
  barsLength: number,
  preset: ChartViewportPreset,
  rightOffset = 0,
): ChartViewport => {
  if (barsLength <= 0) {
    return { startIndex: 0, endIndex: 0 }
  }

  if (preset.type === 'indices') {
    return {
      startIndex: Math.max(0, preset.startIndex),
      endIndex: Math.min(barsLength - 1 + rightOffset, preset.endIndex),
    }
  }

  const bars = Math.max(2, preset.bars)
  const endIndex = barsLength - 1 + rightOffset

  return {
    startIndex: Math.max(0, endIndex - bars + 1),
    endIndex,
  }
}

export const getVisibleBars = <T = ChartBar>(
  bars: ReadonlyArray<T>,
  viewport: ChartViewport,
): Array<T> => {
  if (bars.length === 0) {
    return []
  }

  const { start, end } = visibleBarRange(viewport, bars.length)

  if (end < start) {
    return []
  }

  return bars.slice(start, end + 1)
}

/**
 * Re-anchor a right-anchored viewport onto a replaced series. Used when a full
 * series payload swaps in under a window that was sitting at the right edge.
 *
 * Two things it does that shifting both indices by the bar-count delta did not.
 *
 * A window that covered the WHOLE old series keeps covering the whole series.
 * Its span was never a zoom the user picked, it was whatever the old data
 * allowed: `viewportFromPreset` clamps a 200-bar request down to [0, 21] over a
 * 2-bar series with rightOffset 20. Carrying that 22-wide span onto 302 bars
 * lands on [300, 321], the end of the data, one candle and empty space, until
 * the user hits Fit Content.
 *
 * And a window that was scrolled into the time to come stays that far ahead of
 * the last bar.
 */
export const reanchorViewportToRight = (
  viewport: ChartViewport,
  barsLength: number,
  oldBarsLength: number,
  rightOffset = 0,
): ChartViewport => {
  const restIndex = barsLength - 1 + rightOffset
  const ahead = viewport.endIndex - (oldBarsLength - 1 + rightOffset)

  if (viewport.startIndex <= 0 && ahead >= 0) {
    return { startIndex: 0, endIndex: restIndex }
  }

  const endIndex = restIndex + Math.max(0, ahead)

  const span = viewport.endIndex - viewport.startIndex

  return {
    startIndex: Math.max(0, endIndex - span),
    endIndex,
  }
}
