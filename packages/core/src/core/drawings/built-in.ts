import {
  DEFAULT_FIB_CHANNEL_LEVELS,
  DEFAULT_FIB_EXTENSION_LEVELS,
  DEFAULT_FIB_LEVELS,
  DEFAULT_FIB_TIME_ZONE_LEVELS,
  DEFAULT_FIB_WEDGE_LEVELS,
  DEFAULT_GANN_BOX_LEVELS,
} from './levels'
import { DEFAULT_DRAWING_TEXT_SIZE, DRAWING_COLORS } from './models'
import { drawChannel, drawFibChannel, drawPitchfork } from './figures/channels'
import {
  drawFibExtension,
  drawFibTimeZones,
  drawFibWedge,
  drawFibonacci,
  drawGannBox,
  drawGannFan,
} from './figures/levels'
import {
  drawArrow,
  drawCrossLine,
  drawHorizontalLine,
  drawHorizontalRay,
  drawInfoLine,
  drawLine,
  drawTrendAngle,
  drawVerticalLine,
} from './figures/lines'
import { drawDateRange, drawMeasure } from './figures/measure'
import { drawCallout, drawText } from './figures/notes'
import {
  drawAbcd,
  drawElliottWave,
  drawHeadShoulders,
  drawTriangle,
  drawXabcd,
} from './figures/patterns'
import {
  drawAnchoredVwap,
  drawForecast,
  drawPosition,
} from './figures/plan'
import {
  drawArc,
  drawBrush,
  drawCircle,
  drawEllipse,
  drawHighlighter,
  drawPolyline,
  drawRectangle,
  drawRotatedRectangle,
  drawShape,
} from './figures/shapes'
import type { Pen, Spot } from './figure'
import type {
  BuiltInDrawingToolType,
  DrawingObject,
  DrawingPoint,
} from '../../types'

export type BuiltInTool = Exclude<BuiltInDrawingToolType, 'select'>

type DrawingOf<Type extends BuiltInTool> = Extract<
  DrawingObject,
  { type: Type }
>

type Tool<Type extends BuiltInTool> = {
  /** Clicks it takes. 0 for as many as somebody wants, -1 for by hand. */
  points: number
  color: string
  lineWidth?: number
  /** What a new one starts with besides its points. */
  extras?: Partial<DrawingOf<Type>>
  draw: (pen: Pen, drawing: DrawingOf<Type>) => void
}

const { line, channel, level, pattern, note } = DRAWING_COLORS

/** While a drawing is being made some of its points are not there yet. */
const spotsOf = (
  pen: Pen,
  { points }: { points: Array<DrawingPoint> },
): Array<Spot> => points.map((point) => pen.spot(point))

/** Draws one of two points once both are there. */
const two =
  <Type extends BuiltInTool>(
    draw: (pen: Pen, a: Spot, b: Spot, drawing: DrawingOf<Type>) => void,
  ) =>
  (pen: Pen, drawing: DrawingOf<Type>): void => {
    const [a, b] = spotsOf(
      pen,
      drawing as unknown as { points: Array<DrawingPoint> },
    )
    if (a && b) draw(pen, a, b, drawing)
  }

/** Every tool that comes with the chart. */
export const BUILT_IN_TOOLS: { [Type in BuiltInTool]: Tool<Type> } = {
  // ── Lines ──
  line: {
    points: 2,
    color: line,
    extras: { extend: 'none' },
    draw: two((pen, a, b, { extend = 'none' }) => drawLine(pen, a, b, extend)),
  },
  ray: {
    points: 2,
    color: line,
    extras: { extend: 'right' },
    draw: two((pen, a, b, { extend = 'right' }) => drawLine(pen, a, b, extend)),
  },
  xline: {
    points: 2,
    color: line,
    extras: { extend: 'both' },
    draw: two((pen, a, b, { extend = 'both' }) => drawLine(pen, a, b, extend)),
  },
  'info-line': { points: 2, color: line, draw: two(drawInfoLine) },
  'trend-angle': { points: 2, color: line, draw: two(drawTrendAngle) },
  hline: {
    points: 1,
    color: line,
    draw: (pen, { price }) => drawHorizontalLine(pen, price),
  },
  hray: {
    points: 1,
    color: line,
    draw: (pen, { ts, price }) => drawHorizontalRay(pen, pen.spot({ ts, price })),
  },
  vline: {
    points: 1,
    color: line,
    draw: (pen, { ts }) => drawVerticalLine(pen, ts),
  },
  crossline: {
    points: 1,
    color: line,
    draw: (pen, { point }) => drawCrossLine(pen, pen.spot(point)),
  },

  // ── Channels ──
  channel: {
    points: 3,
    color: channel,
    draw: two((pen, a, b, drawing) =>
      drawChannel(pen, a, b, spotsOf(pen, drawing)[2], drawing.extend),
    ),
  },
  pitchfork: {
    points: 3,
    color: channel,
    draw: two((pen, a, b, drawing) =>
      drawPitchfork(pen, a, b, spotsOf(pen, drawing)[2]),
    ),
  },
  'fib-channel': {
    points: 3,
    color: level,
    extras: { levels: DEFAULT_FIB_CHANNEL_LEVELS },
    draw: two((pen, a, b, drawing) =>
      drawFibChannel(pen, a, b, spotsOf(pen, drawing)[2], drawing.levels),
    ),
  },

  // ── Levels ──
  fibonacci: {
    points: 2,
    color: level,
    extras: { levels: DEFAULT_FIB_LEVELS, zeroAt: 'end', extend: 'right' },
    draw: two(drawFibonacci),
  },
  'fib-extension': {
    points: 3,
    color: level,
    extras: { levels: DEFAULT_FIB_EXTENSION_LEVELS },
    draw: two((pen, a, b, drawing) =>
      drawFibExtension(pen, a, b, spotsOf(pen, drawing)[2], drawing.levels),
    ),
  },
  'fib-time-zone': {
    points: 2,
    color: level,
    extras: { levels: DEFAULT_FIB_TIME_ZONE_LEVELS },
    draw: two((pen, a, b, { levels }) => drawFibTimeZones(pen, a, b, levels)),
  },
  'fib-wedge': {
    points: 3,
    color: level,
    extras: { levels: DEFAULT_FIB_WEDGE_LEVELS },
    draw: two((pen, a, b, drawing) =>
      drawFibWedge(pen, a, b, spotsOf(pen, drawing)[2], drawing.levels),
    ),
  },
  'gann-fan': { points: 2, color: level, draw: two(drawGannFan) },
  'gann-box': {
    points: 2,
    color: level,
    extras: { levels: DEFAULT_GANN_BOX_LEVELS },
    draw: two((pen, a, b, { levels }) => drawGannBox(pen, a, b, levels)),
  },

  // ── Patterns ──
  'abcd-pattern': {
    points: 4,
    color: pattern,
    draw: (pen, drawing) => drawAbcd(pen, spotsOf(pen, drawing)),
  },
  'xabcd-pattern': {
    points: 5,
    color: pattern,
    draw: (pen, drawing) => drawXabcd(pen, spotsOf(pen, drawing)),
  },
  'head-shoulders': {
    points: 7,
    color: pattern,
    draw: (pen, drawing) => drawHeadShoulders(pen, spotsOf(pen, drawing)),
  },
  'triangle-pattern': {
    points: 3,
    color: pattern,
    draw: (pen, drawing) => drawTriangle(pen, spotsOf(pen, drawing)),
  },
  'elliott-wave': {
    points: 0,
    color: pattern,
    extras: { hasStart: true },
    draw: (pen, drawing) =>
      drawElliottWave(pen, spotsOf(pen, drawing), drawing.hasStart === true),
  },

  // ── Shapes ──
  rectangle: { points: 2, color: line, draw: two(drawRectangle) },
  'rotated-rectangle': {
    points: 3,
    color: line,
    draw: two((pen, a, b, drawing) =>
      drawRotatedRectangle(pen, a, b, spotsOf(pen, drawing)[2]),
    ),
  },
  circle: { points: 2, color: line, draw: two(drawCircle) },
  ellipse: { points: 2, color: line, draw: two(drawEllipse) },
  path: { points: 2, color: line, draw: two(drawShape) },
  arc: {
    points: 3,
    color: line,
    draw: two((pen, a, b, drawing) =>
      drawArc(pen, a, b, spotsOf(pen, drawing)[2]),
    ),
  },
  polyline: {
    points: 0,
    color: line,
    draw: (pen, drawing) => drawPolyline(pen, spotsOf(pen, drawing)),
  },

  // ── Notes ──
  text: {
    points: 1,
    color: note,
    extras: { content: 'Text', fontSize: DEFAULT_DRAWING_TEXT_SIZE },
    draw: (pen, { point, content, fontSize }) =>
      drawText(pen, pen.spot(point), content, fontSize),
  },
  callout: {
    points: 2,
    color: note,
    extras: { content: 'Label' },
    draw: two((pen, a, b, { content }) => drawCallout(pen, a, b, content)),
  },
  arrow: { points: 2, color: note, draw: two(drawArrow) },
  brush: {
    points: -1,
    color: line,
    draw: (pen, { points }) => drawBrush(pen, points.map(pen.spotInside, pen)),
  },
  highlighter: {
    points: -1,
    color: line,
    lineWidth: 18,
    draw: (pen, { points, fillOpacity }) =>
      drawHighlighter(pen, points.map(pen.spotInside, pen), fillOpacity),
  },

  // ── Plans ──
  'long-position': {
    points: 2,
    color: note,
    draw: two((pen, a, b, { stop }) => drawPosition(pen, a, b, stop)),
  },
  'short-position': {
    points: 2,
    color: note,
    draw: two((pen, a, b, { stop }) => drawPosition(pen, a, b, stop)),
  },
  forecast: { points: 2, color: note, draw: two(drawForecast) },
  'anchored-vwap': {
    points: 1,
    color: pattern,
    draw: (pen, { point }) => drawAnchoredVwap(pen, point),
  },

  // ── Measuring ──
  measure: { points: 2, color: note, draw: two(drawMeasure) },
  'date-range': { points: 2, color: note, draw: two(drawDateRange) },
  'price-date-range': { points: 2, color: note, draw: two(drawMeasure) },
}

export const isBuiltInTool = (type: string): type is BuiltInTool =>
  Object.hasOwn(BUILT_IN_TOOLS, type)
