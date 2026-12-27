import { parseColor } from '../../color'
import { findBarIndexByTs } from '../../../data/binary-search'
import { compareSeries } from '../../../data/compare-series'
import { createPriceProjection } from '../../../data/price-projection'
import {
  heikinAshiBar,
  isPriceTransformChartType,
  toHeikinAshiBars,
  transformBarsForChartType,
} from '../../../data/price-transforms'
import {
  computePriceRangeForMode,
  expandRangeForMargins,
} from '../../../data/scales'
import {
  computeViewportUniforms,
  createValueScale,
} from '../shaders/viewport-uniforms'
import {
  BAR_SHAPES,
  POINTS_PER_BAR,
  fillBars,
  fillHighToLow,
  fillRibbon,
  fillUnderLine,
  firstChangedPoint,
  pointCount,
  writePoints,
} from './bar-geometry'
import type { LineShape } from './bar-geometry'
import type { ValueScale } from '../shaders/viewport-uniforms'
import type { PriceFrame } from '../../../data/price-projection'
import type { ScaleMargins } from '../../../data/scales'
import type { AreaProgram } from '../programs/area-program'
import type { BarProgram } from '../programs/bar-program'
import type { CandleProgram } from '../programs/candle-program'
import type { LineProgram } from '../programs/line-program'
import type { ThickLineProgram } from '../programs/thick-line-program'
import type { Rgba } from '../../color'
import type { PriceScaleMode } from '../../../../types/viewport'
import type {
  ChartBar,
  ChartSeriesInput,
  ChartTheme,
  ChartType,
  ChartViewport,
  CompareMode,
  NumericRange,
} from '../../../../types'

type PricePassInput = {
  series: Array<ChartSeriesInput>
  viewport: ChartViewport
  compareMode: CompareMode
  chartType: ChartType
  priceScaleMode: PriceScaleMode
  theme: ChartTheme
  candleProgram: CandleProgram
  barProgram: BarProgram
  lineProgram: LineProgram
  areaProgram: AreaProgram
  thickLineProgram: ThickLineProgram
  yRangeOverride?: NumericRange | null
  scaleMargins?: ScaleMargins
  inverted?: boolean
  histogramBaseValue?: number
  /**
   * What is different since the last frame: any of the bars, nothing but the
   * last one (a live tick), or only where one looks. It decides how much goes
   * to the graphics card again.
   */
  changed: 'bars' | 'last bar' | 'view'
  /** Physical pixel width of the WebGL canvas (canvas.width after DPR scaling) */
  canvasPixelWidth: number
  /** Physical pixel height of the WebGL canvas (canvas.height after DPR scaling) */
  canvasPixelHeight: number
  /** Device pixel ratio for line width scaling */
  dpr: number
  /** Per-engine render state, see `PricePassState` */
  state: PricePassState
}

export type PricePassResult = {
  /**
   * What the primary series was drawn against. The axis, the labels, the
   * overlays and the drawings read their place from it.
   */
  frame: PriceFrame
  /** The same for every series by id, when several are compared. */
  seriesFrames?: Map<string, PriceFrame>
}

/**
 * What one chart has on the graphics card. It belongs to one engine: with
 * another one's buffers its numbers mean nothing.
 */
export type PricePassState = {
  /** What the buffers hold. Null when they have to be filled from the start. */
  filled: { kind: string; sourceBars: number; values: ValueScale } | null
  /**
   * The bars that are drawn. Mostly the ones of the series; Heikin-Ashi, Renko
   * and their like are made from those and kept, so moving the chart is free.
   */
  drawn: Array<ChartBar>
  /** The line through them, as pairs of index and value. */
  points: Float32Array
  /** The lines of compared series, in clip space. */
  comparePoints: Float32Array
}

export const createPricePassState = (): PricePassState => ({
  filled: null,
  drawn: [],
  points: new Float32Array(0),
  comparePoints: new Float32Array(0),
})

/** 0 is the first bar that has to be written again, `source.length` none. */
const firstChangedBar = (
  input: PricePassInput,
  kind: string,
  source: Array<ChartBar>,
): number => {
  const { filled } = input.state
  if (filled?.kind !== kind || filled.sourceBars !== source.length) return 0
  if (input.changed === 'view') return source.length
  // One tick can finish a brick or take one back, so those start over.
  return input.changed === 'last bar' &&
    !isPriceTransformChartType(input.chartType)
    ? Math.max(0, source.length - 1)
    : 0
}

const updateDrawnBars = (
  state: PricePassState,
  chartType: ChartType,
  source: Array<ChartBar>,
  from: number,
): void => {
  if (from >= source.length && from > 0) return
  if (isPriceTransformChartType(chartType)) {
    state.drawn = transformBarsForChartType(source, chartType)
  } else if (chartType !== 'heikinAshi') {
    state.drawn = source
  } else if (from === 0) {
    state.drawn = toHeikinAshiBars(source)
  } else {
    state.drawn[from] = heikinAshiBar(source[from], state.drawn[from - 1])
  }
}

/** One thin line per series, made anew every frame from what is on screen. */
const renderCompared = (
  input: PricePassInput,
  series: Array<ChartSeriesInput>,
): PricePassResult => {
  const { state, viewport } = input
  const primaryBars = series[0].bars
  const total = Math.max(1, viewport.endIndex - viewport.startIndex + 1)
  const compared = compareSeries({
    series,
    compareMode: input.compareMode,
    viewport,
    priceScaleMode: input.priceScaleMode,
    scaleMargins: input.scaleMargins,
    inverted: input.inverted,
    rangeOverride: input.yRangeOverride,
  })

  for (const { bars, frame, color } of compared) {
    // Clip space is a plot two units high, counted from its middle.
    const plot = createPriceProjection(frame, 2)
    if (state.comparePoints.length < bars.length * 2) {
      state.comparePoints = new Float32Array(bars.length * 2)
    }
    const points = state.comparePoints
    let at = 0
    for (const bar of bars) {
      const index = findBarIndexByTs(primaryBars, bar.ts)
      points[at++] = ((index - viewport.startIndex + 0.5) / total) * 2 - 1
      points[at++] = 1 - plot.toY(bar.close)
    }
    if (at >= 4) {
      input.lineProgram.draw(points.subarray(0, at), parseColor(color))
    }
  }

  return {
    frame: compared[0].frame,
    seriesFrames: new Map(compared.map(({ id, frame }) => [id, frame])),
  }
}

export const renderPricePass = (input: PricePassInput): PricePassResult => {
  const { state, chartType, viewport } = input
  const mode = input.priceScaleMode
  const visibleSeries = input.series.filter((item) => item.visible !== false)

  if (visibleSeries.length !== 1) {
    state.filled = null
    return visibleSeries.length > 1
      ? renderCompared(input, visibleSeries)
      : { frame: { range: { min: 0, max: 1 }, mode, basePrice: 0 } }
  }

  const [{ bars: source, color }] = visibleSeries
  const isLog = mode === 'logarithmic'
  const base = input.histogramBaseValue ?? 0
  const kind = [chartType, isLog, base].join()
  const from = firstChangedBar(input, kind, source)
  updateDrawnBars(state, chartType, source, from)

  // Bricks are fewer than the bars they are made from, or more. The newest one
  // sits on the newest bar, so the end of the chart shows the latest ones.
  const bars = state.drawn
  const indexOffset = source.length - bars.length
  const firstVisible = Math.max(
    0,
    Math.floor(viewport.startIndex) - indexOffset,
  )
  const lastVisible = Math.min(
    bars.length - 1,
    Math.ceil(viewport.endIndex) - indexOffset,
  )
  const visibleBars = bars.slice(firstVisible, lastVisible + 1)

  // Percent count from a price that was paid, not from an average of four.
  const firstBar = (chartType === 'heikinAshi' ? source : bars)[firstVisible]
  const basePrice = firstBar?.close ?? 0

  const frame: PriceFrame = {
    range:
      input.yRangeOverride ??
      expandRangeForMargins(
        computePriceRangeForMode(visibleBars, mode, basePrice),
        input.scaleMargins,
        input.inverted,
        mode,
      ),
    mode,
    basePrice,
  }

  // The baseline series is drawn on the overlay, which clips above and below.
  if (chartType === 'baseline') {
    state.filled = null
    return { frame }
  }

  const values =
    from > 0 && state.filled
      ? state.filled.values
      : createValueScale(isLog, bars[bars.length - 1]?.close ?? 0)
  state.filled = { kind, sourceBars: source.length, values }

  const uniforms = computeViewportUniforms(
    viewport,
    frame,
    values,
    input.canvasPixelWidth,
    input.canvasPixelHeight,
  )

  // One more on both sides: half of its body, or the line to it, may be seen.
  const first = Math.max(0, firstVisible - 1)
  const last = Math.min(bars.length - 1, lastVisible + 1)
  const isChanged = from < source.length

  const shape = BAR_SHAPES[chartType]
  if (shape) {
    const program = chartType === 'bar' ? input.barProgram : input.candleProgram
    if (isChanged) {
      fillBars(program, shape, bars, from, values, { base, indexOffset })
    }
    const perBar = shape.parts.length
    program.draw(
      first * perBar,
      (last - first + 1) * perBar,
      {
        up: parseColor(input.theme.upCandle),
        down: parseColor(input.theme.downCandle),
      },
      uniforms,
    )
    return { frame }
  }

  const seriesColor = parseColor(color ?? '#4aa8ff')
  const withOpacity = (opacity: number): Rgba => [
    seriesColor[0],
    seriesColor[1],
    seriesColor[2],
    opacity,
  ]
  const isBand = chartType === 'hlcArea'
  const line: LineShape = isBand
    ? 'straight'
    : chartType === 'stepLine'
      ? 'step'
      : 'smooth'
  const total = pointCount(line, bars.length)
  // Every point of a line is two corners, of the ribbon and of the fill below.
  const corners = (last - first) * POINTS_PER_BAR[line] * 2 + 2
  const firstCorner = first * POINTS_PER_BAR[line] * 2
  const point = firstChangedPoint(line, from)

  const [upR, upG, upB] = parseColor(input.theme.upCandle)
  const [downR, downG, downB] = parseColor(input.theme.downCandle)
  const lines: Array<{ field: 'high' | 'low' | 'close'; color: Rgba }> = isBand
    ? [
        { field: 'high', color: [upR, upG, upB, 0.9] },
        { field: 'low', color: [downR, downG, downB, 0.9] },
        { field: 'close', color: withOpacity(1) },
      ]
    : [{ field: 'close', color: withOpacity(1) }]

  if (isChanged) {
    lines.forEach(({ field }, index) => {
      state.points = writePoints(
        state.points,
        line,
        bars,
        field,
        values,
        Math.max(0, point - 1),
      )
      fillRibbon(
        input.thickLineProgram,
        state.points,
        total,
        point,
        index,
        lines.length,
      )
    })
    if (isBand) {
      fillHighToLow(input.areaProgram, bars, from, values)
    } else if (chartType === 'area') {
      fillUnderLine(
        input.areaProgram,
        state.points,
        total,
        point,
        values.toValue(0),
      )
    }
  }

  if (isBand || chartType === 'area') {
    input.areaProgram.draw(
      firstCorner,
      corners,
      isBand
        ? { top: withOpacity(0.14), bottom: withOpacity(0.14) }
        : { top: withOpacity(0.55), bottom: withOpacity(0.04) },
      uniforms,
    )
  }
  lines.forEach((item, index) => {
    input.thickLineProgram.draw(
      index * total * 2 + firstCorner,
      corners,
      item.color,
      // Two CSS pixels wide: half of that is one, in physical pixels.
      input.dpr,
      uniforms,
    )
  })

  return { frame }
}
