import { findBarIndexByTs } from './binary-search'
import {
  computePriceRangeForMode,
  expandRangeForMargins,
  padRange,
  transformPriceForMode,
} from './scales'
import { visibleBarRange } from './viewport-slicer'
import type { ScaleMargins } from './scales'
import type { PriceFrame } from './price-projection'
import type {
  ChartBar,
  ChartSeriesInput,
  ChartViewport,
  CompareMode,
  NumericRange,
} from '../../types'
import type { PriceScaleMode } from '../../types/viewport'

export type ComparedSeries = {
  id: string
  color: string
  /** The bars of this series in the time that is on screen. */
  bars: Array<ChartBar>
  /** What its prices are drawn against. */
  frame: PriceFrame
}

type CompareInput = {
  /** The visible series, the primary one first. */
  series: Array<ChartSeriesInput>
  compareMode: CompareMode
  viewport: ChartViewport
  priceScaleMode: PriceScaleMode
  scaleMargins?: ScaleMargins
  inverted?: boolean
  /** The range somebody dragged the price axis to. */
  rangeOverride?: NumericRange | null
}

const DEFAULT_COLORS = ['#00d084', '#4aa8ff', '#ffb020', '#8b7dff', '#f86f9f']
const DUAL_AXIS_COLORS = ['#4aa8ff', '#ffb020']

/**
 * The bars of a compared series between the first and the last moment on screen.
 * By time, not by position: a pair that was listed later, or whose history is
 * shorter, has other bars at the same positions.
 */
const barsOnScreen = (
  bars: Array<ChartBar>,
  primaryBars: Array<ChartBar>,
  viewport: ChartViewport,
): Array<ChartBar> => {
  const { start, end } = visibleBarRange(viewport, primaryBars.length)
  if (end < start || bars.length === 0) return []
  const from = primaryBars[start].ts
  const to = primaryBars[end].ts
  const first = findBarIndexByTs(bars, from)
  let last = findBarIndexByTs(bars, to)
  if (bars[last].ts > to) last -= 1
  if (bars[first].ts < from) return []
  return bars.slice(first, last + 1)
}

/**
 * The same window counted in the bars of another series, whose history can be
 * shorter or longer. What it draws at its own positions lands under the bars of
 * the primary series.
 */
export const viewportInSeries = (
  viewport: ChartViewport,
  primaryBars: Array<ChartBar>,
  bars: Array<ChartBar>,
): ChartViewport => {
  if (bars === primaryBars || bars.length === 0 || primaryBars.length === 0) {
    return viewport
  }
  const { end } = visibleBarRange(viewport, primaryBars.length)
  const ts = Math.min(primaryBars[end].ts, bars[bars.length - 1].ts)
  const shift =
    findBarIndexByTs(bars, ts) - findBarIndexByTs(primaryBars, ts)
  return {
    startIndex: viewport.startIndex + shift,
    endIndex: viewport.endIndex + shift,
  }
}

const closeRange = (
  series: Array<{ bars: Array<ChartBar>; base: number }>,
  mode: PriceScaleMode,
): NumericRange => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const { bars, base } of series) {
    for (const bar of bars) {
      const value = transformPriceForMode(bar.close, base, mode)
      if (value < min) min = value
      if (value > max) max = value
    }
  }
  return max >= min ? padRange({ min, max }, 0) : { min: 0, max: 1 }
}

/**
 * Several series on one plot. Each gets the frame it is drawn against, and
 * everything else that belongs to it (labels, indicators) uses the same one.
 *
 * - `indexed`: one axis that counts from 100 at the first visible close of each.
 * - `price`: one axis of prices.
 * - `dual-axis`: the primary on the axis, every other one on a range of its own.
 */
export const compareSeries = (input: CompareInput): Array<ComparedSeries> => {
  const { series, compareMode, viewport, rangeOverride } = input
  const primaryBars = series[0]?.bars ?? []
  const dual = compareMode === 'dual-axis'

  const shown = series.map((item, index) => {
    const bars = barsOnScreen(item.bars, primaryBars, viewport)
    return {
      id: item.id,
      color:
        item.color ??
        (dual
          ? DUAL_AXIS_COLORS[Math.min(index, 1)]
          : DEFAULT_COLORS[index % DEFAULT_COLORS.length]),
      bars,
      base: bars[0]?.close ?? 0,
    }
  })

  const fit = (range: NumericRange, mode: PriceScaleMode): NumericRange =>
    expandRangeForMargins(range, input.scaleMargins, input.inverted, mode)

  if (dual) {
    const mode = input.priceScaleMode
    return shown.map(({ id, color, bars, base }, index) => ({
      id,
      color,
      bars,
      frame: {
        range:
          (index === 0 ? rangeOverride : null) ??
          fit(computePriceRangeForMode(bars, mode), mode),
        mode,
        basePrice: base,
      },
    }))
  }

  // One axis for all: an index, or prices. A percentage of several prices is an
  // index already, so only the logarithm is left to choose on an axis of prices.
  const mode: PriceScaleMode =
    compareMode === 'indexed'
      ? 'indexedTo100'
      : input.priceScaleMode === 'logarithmic'
        ? 'logarithmic'
        : 'normal'
  const range = rangeOverride ?? fit(closeRange(shown, mode), mode)

  return shown.map(({ id, color, bars, base }) => ({
    id,
    color,
    bars,
    frame: { range, mode, basePrice: base },
  }))
}
