import type { ChartBar, LineStyleType } from './data'
import type { ChartTheme } from './theme'

export type BuiltInDrawingToolType =
  | 'select'
  | 'line'
  | 'arrow'
  | 'ray'
  | 'xline'
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'path'
  | 'hline'
  | 'hray'
  | 'vline'
  | 'crossline'
  | 'fibonacci'
  | 'text'
  | 'measure'
  | 'info-line'
  | 'trend-angle'
  | 'long-position'
  | 'short-position'
  | 'date-range'
  | 'callout'
  | 'channel'
  | 'pitchfork'
  | 'fib-extension'
  | 'fib-channel'
  | 'polyline'
  | 'triangle-pattern'
  | 'abcd-pattern'
  | 'xabcd-pattern'
  | 'head-shoulders'
  | 'anchored-vwap'
  | 'forecast'
  | 'brush'
  | 'highlighter'
  | 'arc'
  | 'rotated-rectangle'
  | 'gann-fan'
  | 'gann-box'
  | 'fib-time-zone'
  | 'fib-wedge'
  | 'elliott-wave'
  | 'price-date-range'

export type DrawingToolType = BuiltInDrawingToolType | `custom:${string}`

export type DrawingPoint = {
  ts: number
  price: number
}

export type DrawingBase = {
  id: string
  type: DrawingToolType
  color: string
  lineWidth: number
  visible: boolean
  seriesId?: string
  locked?: boolean
  lineStyle?: LineStyleType
  fillColor?: string
  fillOpacity?: number
  /**
   * A name of its own, for a list of drawings. Levels, moments and boxes have it
   * written on them.
   */
  label?: string
  /**
   * Lines and shading go behind the candles. Words and prices stay in front of
   * them, where they can be read.
   */
  behindSeries?: boolean
}

export type LineExtendMode = 'none' | 'left' | 'right' | 'both'

export type LineDrawing = DrawingBase & {
  type: 'line'
  points: [DrawingPoint, DrawingPoint]
  extend?: LineExtendMode
}

export type RectangleDrawing = DrawingBase & {
  type: 'rectangle'
  points: [DrawingPoint, DrawingPoint]
}

export type CircleDrawing = DrawingBase & {
  type: 'circle'
  points: [DrawingPoint, DrawingPoint]
}

export type HorizontalLineDrawing = DrawingBase & {
  type: 'hline'
  price: number
}

export type VerticalLineDrawing = DrawingBase & {
  type: 'vline'
  ts: number
}

export type FibonacciDrawing = DrawingBase & {
  type: 'fibonacci'
  points: [DrawingPoint, DrawingPoint]
  levels?: Array<number>
  /**
   * Which of the two points is level 0. Traders look for it where the move
   * ended, and new drawings have it there. Default 'start', the way drawings
   * of 3.0 and older were counted.
   */
  zeroAt?: 'start' | 'end'
  /** Whether the levels go on past the two points. Default 'none'. */
  extend?: LineExtendMode
}

export type TextDrawing = DrawingBase & {
  type: 'text'
  point: DrawingPoint
  content: string
  fontSize?: number
}

export type ArrowDrawing = DrawingBase & {
  type: 'arrow'
  points: [DrawingPoint, DrawingPoint]
}

export type RayDrawing = DrawingBase & {
  type: 'ray'
  points: [DrawingPoint, DrawingPoint]
  extend?: LineExtendMode
}

export type ExtendedLineDrawing = DrawingBase & {
  type: 'xline'
  points: [DrawingPoint, DrawingPoint]
  extend?: LineExtendMode
}

export type EllipseDrawing = DrawingBase & {
  type: 'ellipse'
  points: [DrawingPoint, DrawingPoint]
}

export type PathShapePreset =
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'hexagon'
  | 'pentagon'
  | 'cross'
  | 'heart'
  | 'flag'
  | 'checkmark'
  | 'xmark'

export type PathDrawing = DrawingBase & {
  type: 'path'
  points: [DrawingPoint, DrawingPoint]
  /** SVG path `d` attribute, or omit if using a preset. */
  pathData?: string
  /** Named preset from the built-in shape catalog. */
  preset?: PathShapePreset
  fill?: boolean
}

export type MeasureDrawing = DrawingBase & {
  type: 'measure'
  points: [DrawingPoint, DrawingPoint]
}

export type HorizontalRayDrawing = DrawingBase & {
  type: 'hray'
  price: number
  ts: number
}

export type CrossLineDrawing = DrawingBase & {
  type: 'crossline'
  point: DrawingPoint
}

export type InfoLineDrawing = DrawingBase & {
  type: 'info-line'
  points: [DrawingPoint, DrawingPoint]
}

export type TrendAngleDrawing = DrawingBase & {
  type: 'trend-angle'
  points: [DrawingPoint, DrawingPoint]
}

export type LongPositionDrawing = DrawingBase & {
  type: 'long-position'
  /** Where it is bought and when, and the target. */
  points: [DrawingPoint, DrawingPoint]
  /** The price that ends it at a loss. */
  stop?: number
}

export type ShortPositionDrawing = DrawingBase & {
  type: 'short-position'
  /** Where it is sold and when, and the target. */
  points: [DrawingPoint, DrawingPoint]
  /** The price that ends it at a loss. */
  stop?: number
}

export type DateRangeDrawing = DrawingBase & {
  type: 'date-range'
  points: [DrawingPoint, DrawingPoint]
}

export type CalloutDrawing = DrawingBase & {
  type: 'callout'
  points: [DrawingPoint, DrawingPoint]
  content: string
}

export type ChannelDrawing = DrawingBase & {
  type: 'channel'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
  /** Whether both sides go on past the first two points. Default 'none'. */
  extend?: LineExtendMode
}

export type PitchforkDrawing = DrawingBase & {
  type: 'pitchfork'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
}

export type FibExtensionDrawing = DrawingBase & {
  type: 'fib-extension'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
  levels?: Array<number>
}

export type FibChannelDrawing = DrawingBase & {
  type: 'fib-channel'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
  levels?: Array<number>
}

export type PolylineDrawing = DrawingBase & {
  type: 'polyline'
  points: Array<DrawingPoint>
}

export type TrianglePatternDrawing = DrawingBase & {
  type: 'triangle-pattern'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
}

export type AbcdPatternDrawing = DrawingBase & {
  type: 'abcd-pattern'
  points: Array<DrawingPoint>
}

export type XabcdPatternDrawing = DrawingBase & {
  type: 'xabcd-pattern'
  points: Array<DrawingPoint>
}

export type HeadShouldersDrawing = DrawingBase & {
  type: 'head-shoulders'
  points: Array<DrawingPoint>
}

export type AnchoredVwapDrawing = DrawingBase & {
  type: 'anchored-vwap'
  point: DrawingPoint
}

export type ForecastDrawing = DrawingBase & {
  type: 'forecast'
  points: [DrawingPoint, DrawingPoint]
}

export type BrushDrawing = DrawingBase & {
  type: 'brush'
  points: Array<DrawingPoint>
}

export type HighlighterDrawing = DrawingBase & {
  type: 'highlighter'
  points: Array<DrawingPoint>
}

export type ArcDrawing = DrawingBase & {
  type: 'arc'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
}

export type RotatedRectangleDrawing = DrawingBase & {
  type: 'rotated-rectangle'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
}

export type GannFanDrawing = DrawingBase & {
  type: 'gann-fan'
  points: [DrawingPoint, DrawingPoint]
}

export type GannBoxDrawing = DrawingBase & {
  type: 'gann-box'
  points: [DrawingPoint, DrawingPoint]
  levels?: Array<number>
}

export type FibTimeZoneDrawing = DrawingBase & {
  type: 'fib-time-zone'
  points: [DrawingPoint, DrawingPoint]
  levels?: Array<number>
}

export type FibWedgeDrawing = DrawingBase & {
  type: 'fib-wedge'
  points: [DrawingPoint, DrawingPoint, DrawingPoint]
  levels?: Array<number>
}

export type ElliottWaveDrawing = DrawingBase & {
  type: 'elliott-wave'
  points: Array<DrawingPoint>
  /**
   * The first point is where wave 1 starts, so it has no number. New drawings
   * have it. Without it the first point is number 1, the way drawings of 3.0
   * and older were counted.
   */
  hasStart?: boolean
}

export type PriceDateRangeDrawing = DrawingBase & {
  type: 'price-date-range'
  points: [DrawingPoint, DrawingPoint]
}

export type CustomDrawingObject = DrawingBase & {
  type: `custom:${string}`
  [key: string]:
    | boolean
    | number
    | string
    | DrawingPoint
    | Array<DrawingPoint>
    | undefined
}

export type DrawingObject =
  | LineDrawing
  | ArrowDrawing
  | RayDrawing
  | ExtendedLineDrawing
  | RectangleDrawing
  | CircleDrawing
  | EllipseDrawing
  | PathDrawing
  | HorizontalLineDrawing
  | HorizontalRayDrawing
  | VerticalLineDrawing
  | CrossLineDrawing
  | FibonacciDrawing
  | TextDrawing
  | MeasureDrawing
  | InfoLineDrawing
  | TrendAngleDrawing
  | LongPositionDrawing
  | ShortPositionDrawing
  | DateRangeDrawing
  | CalloutDrawing
  | ChannelDrawing
  | PitchforkDrawing
  | FibExtensionDrawing
  | FibChannelDrawing
  | PolylineDrawing
  | TrianglePatternDrawing
  | AbcdPatternDrawing
  | XabcdPatternDrawing
  | HeadShouldersDrawing
  | AnchoredVwapDrawing
  | ForecastDrawing
  | BrushDrawing
  | HighlighterDrawing
  | ArcDrawing
  | RotatedRectangleDrawing
  | GannFanDrawing
  | GannBoxDrawing
  | FibTimeZoneDrawing
  | FibWedgeDrawing
  | ElliottWaveDrawing
  | PriceDateRangeDrawing
  | CustomDrawingObject

export type DrawingHandle = {
  id: string
  x: number
  y: number
  /** A handle that only goes up and down, or only along the time axis. */
  moves?: 'price' | 'time'
}

export type DrawingHit = {
  drawingId: string
  handleId?: string
  distance: number
}

export type DrawingCreateContext = {
  id: string
  point: DrawingPoint
  seriesId?: string
  /** Tool-specific metadata (e.g., path preset name). */
  meta?: Record<string, unknown>
}

export type DrawingHitTestContext = {
  drawing: DrawingObject
  x: number
  y: number
  bars: Array<ChartBar>
  toX: (ts: number) => number
  toY: (price: number) => number
}

export type DrawingRenderContext = {
  ctx: CanvasRenderingContext2D
  drawing: DrawingObject
  width: number
  height: number
  bars: Array<ChartBar>
  toX: (ts: number) => number
  toY: (price: number) => number
  /**
   * The colours and fonts of the chart it is on. The chart always gives them.
   * Without them a drawing of ours has no ground behind its words.
   */
  theme?: ChartTheme
}

/** Where prices and moments are on the plot, and what is at a place. */
export type DrawingPlot = {
  toX: (ts: number) => number
  toY: (price: number) => number
  toPoint: (x: number, y: number) => DrawingPoint
}

export type DrawingShapeDefinition = {
  type: DrawingToolType
  createDefault: (context: DrawingCreateContext) => DrawingObject
  hitTest: (context: DrawingHitTestContext) => DrawingHit | null
  render: (context: DrawingRenderContext) => void
  getHandles: (
    drawing: DrawingObject,
    toX: (ts: number) => number,
    toY: (price: number) => number,
  ) => Array<DrawingHandle>
  /** Update drawing while dragging to create (e.g., drag second point). */
  onDrag?: (drawing: DrawingObject, point: DrawingPoint) => DrawingObject
  /** Move an entire drawing by a ts/price delta. */
  onShift?: (
    drawing: DrawingObject,
    deltaTs: number,
    deltaPrice: number,
  ) => DrawingObject
  /** Resize via a specific handle. */
  onHandleResize?: (
    drawing: DrawingObject,
    handleId: string,
    point: DrawingPoint,
    plot?: DrawingPlot,
  ) => DrawingObject
  /**
   * Number of points needed: a click for each. 0 for as many as somebody wants
   * (polyline). Without it a shape is made in one go, from where the pointer
   * goes down to where it is let go.
   */
  pointCount?: number
  /** Called after each click during multi-point creation. Returns updated drawing with the new point added. */
  onPointAdded?: (
    drawing: DrawingObject,
    point: DrawingPoint,
    index: number,
  ) => DrawingObject
  /** Live preview while cursor moves between clicks in multi-point mode. */
  onGhostPreview?: (
    drawing: DrawingObject,
    cursorPoint: DrawingPoint,
    nextIndex: number,
  ) => DrawingObject
}

export type DrawingChangeReason =
  | 'add'
  | 'update'
  | 'remove'
  | 'clear'
  | 'move'
  | 'resize'
  | 'replace'

export type DrawingSelection = {
  drawingId: string | null
  handleId: string | null
}

/**
 * Style overrides applied to newly created drawings, keyed by tool type.
 * Lets the host remember the user's last-used style per tool ("draw the next
 * fib in purple too") without patching drawings after creation.
 */
export type DrawingStyleDefaults = Partial<
  Record<
    DrawingToolType,
    {
      color?: string
      lineWidth?: number
      lineStyle?: LineStyleType
      fillOpacity?: number
    }
  >
>

/**
 * A drawing that is being made: which point comes next, and where the pointer
 * is. For a host that says so next to the pointer.
 */
export type DrawingPlacing = {
  tool: DrawingToolType
  /** Points that are there already. */
  placed: number
  /**
   * How many it takes: 0 for as many as somebody wants, -1 for one that is
   * drawn by hand.
   */
  needed: number
  /** The pointer, in CSS pixels from the top left corner of the chart. */
  x: number
  y: number
  price: number
  ts: number
  /** The price of the bar that the magnet holds on to. */
  caught: 'open' | 'high' | 'low' | 'close' | null
  /** Shift is held: it goes straight on from the point before. */
  isStraight: boolean
  /** The pointer is down. */
  isPressed: boolean
}

/** Which drawings are behind the candles and which in front, back to front. */
export type DrawingLayers = {
  behind: Array<string>
  inFront: Array<string>
}

/** Where a drawing goes among the others. The candles count as one of them. */
export type DrawingStep = 'front' | 'back' | 'forward' | 'backward'

/** A sign on a drawing that is not a part of it: the host tells it by price. */
export type DrawingMark = 'bell'

/**
 * Where a drawing is on the chart, in CSS pixels from its top left corner. For
 * a host that puts something beside it.
 */
export type DrawingPlace = {
  drawingId: string
  /** What can be seen of it. Null while all of it is off the plot. */
  box: { x: number; y: number; width: number; height: number } | null
  /**
   * Its words: what is written in a text or a callout, or the name on a line.
   * There is a place for them also when there are none yet.
   */
  words: {
    x: number
    y: number
    width: number
    height: number
    text: string
    fontSize: number
    /** The colour of the words, and what is behind them. */
    color: string
    background: string
    /** Which side stays where it is when there are more of them. */
    align: 'left' | 'center' | 'right'
  } | null
  /** Somebody is moving it or pulling at it. */
  isHeld: boolean
}

/** Room for something small beside a drawing, like a bar with its colours. */
export type DrawingRoomRequest = {
  id: string
  /** How large it is, in CSS pixels. */
  width: number
  height: number
  /** Parts of the plot that something else stands on. */
  inset?: { top?: number; right?: number; bottom?: number; left?: number }
}

export type DrawingRoom = {
  x: number
  y: number
  /** Below the drawing, and not above it. */
  isBelow: boolean
}

/** What a drawing says, for a chart in another language. */
export type DrawingWords = {
  bars: (count: number) => string
  /** The time something takes, in its largest two units. */
  span: (span: {
    days: number
    hours: number
    minutes: number
    seconds: number
  }) => string
  target: string
  stop: string
  /** A target or a stop that was reached: after 3h 15m. */
  after: (span: string) => string
  /** The moment of a forecast. */
  by: (time: string) => string
  /** What can be won for one that can be lost: 2.5 to 1. */
  ratio: (ratio: string) => string
  vwapSince: (time: string) => string
  neckline: string
}
