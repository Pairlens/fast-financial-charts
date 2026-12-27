import type { ValueScale } from '../shaders/viewport-uniforms'
import type { GeometryProgram } from '../programs/geometry-program'
import type { ChartBar, ChartType } from '../../../../types'

type Ohlc = Pick<ChartBar, 'open' | 'high' | 'low' | 'close'>

// ── Bars as rectangles ──

export type BarShape = {
  /** One item each, see the `part` of the candle and the bar program. */
  parts: ReadonlyArray<number>
  /** What a bar is drawn from. The colour is up when it closes at its open or above. */
  pick: (bars: Array<ChartBar>, index: number, base: number) => Ohlc
}

const asItIs: BarShape['pick'] = (bars, index) => bars[index]

const closeBefore = (bars: Array<ChartBar>, index: number): number =>
  index > 0 ? bars[index - 1].close : bars[index].open

const CANDLE: BarShape = { parts: [0, 1], pick: asItIs }

/** How a chart type draws a bar. The ones that draw lines are not in here. */
export const BAR_SHAPES: Partial<Record<ChartType, BarShape>> = {
  candles: CANDLE,
  heikinAshi: CANDLE,
  renko: CANDLE,
  lineBreak: CANDLE,
  kagi: CANDLE,
  pointFigure: CANDLE,
  hollowCandles: { parts: [2, 1], pick: asItIs },
  bar: { parts: [0, 1, 2], pick: asItIs },
  histogram: {
    parts: [0],
    pick: (bars, index, base) => {
      const { close } = bars[index]
      return {
        open: base,
        high: Math.max(close, base),
        low: Math.min(close, base),
        close,
      }
    },
  },
  // Both are coloured by the close before.
  highLow: {
    parts: [3],
    pick: (bars, index) => {
      const { high, low, close } = bars[index]
      return { open: closeBefore(bars, index), high, low, close }
    },
  },
  column: {
    parts: [3],
    pick: (bars, index, base) => {
      const { close } = bars[index]
      return {
        open: closeBefore(bars, index),
        high: Math.max(close, base),
        low: Math.min(close, base),
        close,
      }
    },
  },
}

/**
 * Write the bars from `from` on and bring them to the graphics card.
 * `indexOffset` moves bars that were made from others to where they belong.
 */
export const fillBars = (
  program: GeometryProgram,
  shape: BarShape,
  bars: Array<ChartBar>,
  from: number,
  { toValue }: ValueScale,
  options: { base: number; indexOffset: number },
): void => {
  const { parts, pick } = shape
  const out = program.items(bars.length * parts.length)
  let at = from * parts.length * 6

  for (let index = from; index < bars.length; index += 1) {
    const bar = pick(bars, index, options.base)
    const open = toValue(bar.open)
    const high = toValue(bar.high)
    const low = toValue(bar.low)
    const close = toValue(bar.close)
    for (const part of parts) {
      out[at++] = open
      out[at++] = high
      out[at++] = low
      out[at++] = close
      out[at++] = index + options.indexOffset
      out[at++] = part
    }
  }

  uploadFrom(program, from * parts.length, bars.length * parts.length)
}

// ── Bars as lines ──

/** `smooth` is a curve through the closes, `step` holds each until the next. */
export type LineShape = 'smooth' | 'step' | 'straight'

/** Points from one bar to the next. */
export const POINTS_PER_BAR: Record<LineShape, number> = {
  smooth: 4,
  step: 2,
  straight: 1,
}

export const pointCount = (shape: LineShape, bars: number): number =>
  bars === 0 ? 0 : (bars - 1) * POINTS_PER_BAR[shape] + 1

/**
 * The first point that is different, or has a different neighbour, once the bars
 * from `from` on are. A curve already bends towards a bar two bars before it.
 */
export const firstChangedPoint = (shape: LineShape, from: number): number => {
  if (from === 0) return 0
  if (shape === 'smooth') return Math.max(0, from - 2) * 4
  return from * POINTS_PER_BAR[shape] - 1
}

/**
 * Write a line as pairs of bar index and value, from point `from` on.
 * Returns where they are, which is a new place when `out` was too small.
 */
export const writePoints = (
  out: Float32Array,
  shape: LineShape,
  bars: Array<ChartBar>,
  field: 'high' | 'low' | 'close',
  { toValue }: ValueScale,
  from: number,
): Float32Array => {
  const total = pointCount(shape, bars.length)
  const points = out.length < total * 2 ? new Float32Array(total * 2) : out
  const perBar = POINTS_PER_BAR[shape]
  const last = bars.length - 1
  const firstBar = points === out ? Math.floor(from / perBar) : 0
  const valueOf = (index: number): number => toValue(bars[index][field])
  let at = firstBar * perBar * 2

  for (let index = firstBar; index <= last; index += 1) {
    const value = valueOf(index)
    points[at++] = index
    points[at++] = value
    if (index === last || shape === 'straight') continue

    if (shape === 'step') {
      points[at++] = index + 1
      points[at++] = value
      continue
    }

    // Catmull-Rom with half the tension, as a cubic Bézier.
    const next = valueOf(index + 1)
    const before = valueOf(Math.max(0, index - 1))
    const after = valueOf(Math.min(last, index + 2))
    const leave = value + (next - before) / 6
    const arrive = next - (after - value) / 6
    for (let step = 1; step < perBar; step += 1) {
      const t = step / perBar
      const u = 1 - t
      points[at++] = index + t
      points[at++] =
        u * u * u * value +
        3 * u * u * t * leave +
        3 * u * t * t * arrive +
        t * t * t * next
    }
  }

  return points
}

/**
 * The two edges of a line of any width, for the thick line program. Several
 * lines lie one after the other: `line` says which of them this is.
 */
export const fillRibbon = (
  program: GeometryProgram,
  points: Float32Array,
  total: number,
  from: number,
  line = 0,
  lines = 1,
): void => {
  const out = program.items(total * 2 * lines)
  const start = line * total * 2
  let at = (start + from * 2) * 7

  for (let point = from; point < total; point += 1) {
    const before = Math.max(0, point - 1) * 2
    const here = point * 2
    const after = Math.min(total - 1, point + 1) * 2
    for (let side = -1; side <= 1; side += 2) {
      out[at++] = points[here]
      out[at++] = points[here + 1]
      out[at++] = points[before]
      out[at++] = points[before + 1]
      out[at++] = points[after]
      out[at++] = points[after + 1]
      out[at++] = side
    }
  }

  // All lines go up together once the last one is written.
  if (from > 0) program.uploadPart(start + from * 2, (total - from) * 2)
  else if (line === lines - 1) program.upload(total * 2 * lines)
}

/** The fill from a line down to `floor`, for the area program. */
export const fillUnderLine = (
  program: GeometryProgram,
  points: Float32Array,
  total: number,
  from: number,
  floor: number,
): void => {
  const out = program.items(total * 2)
  let at = from * 4
  for (let point = from; point < total; point += 1) {
    out[at++] = points[point * 2]
    out[at++] = points[point * 2 + 1]
    out[at++] = points[point * 2]
    out[at++] = floor
  }
  uploadFrom(program, from * 2, total * 2)
}

/** The fill between the highs and the lows, for the area program. */
export const fillHighToLow = (
  program: GeometryProgram,
  bars: Array<ChartBar>,
  from: number,
  { toValue }: ValueScale,
): void => {
  const out = program.items(bars.length * 2)
  let at = from * 4
  for (let index = from; index < bars.length; index += 1) {
    out[at++] = index
    out[at++] = toValue(bars[index].high)
    out[at++] = index
    out[at++] = toValue(bars[index].low)
  }
  uploadFrom(program, from * 2, bars.length * 2)
}

const uploadFrom = (
  program: GeometryProgram,
  first: number,
  count: number,
): void => {
  if (first > 0) program.uploadPart(first, count - first)
  else program.upload(count)
}
