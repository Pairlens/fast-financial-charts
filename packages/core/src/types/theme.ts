import type { CustomSeriesBar } from './custom-series'
import type { ChartBar } from './data'
import type {
  DrawingObject,
  DrawingPlace,
  DrawingPlacing,
  DrawingWords,
} from './drawings'
import type { IndicatorInstance } from './indicators'
import type { ChartViewport } from './viewport'

export type ChartStateChangeReason =
  | 'data'
  | 'viewport'
  | 'drawings'
  | 'selection'
  | 'indicators'
  | 'indicator-config'
  | 'theme'
  | 'interaction'
  | 'tool'
  | 'panes'

export type ChartThemeIndicatorPalette = {
  macd: {
    signal: string
    histogramUp: string
    histogramDown: string
    zeroLine: string
  }
  rsi: {
    guide: string
  }
  volume: {
    up: string
    down: string
  }
  stochastic: {
    signal: string
    guide: string
  }
  ichimoku: {
    tenkan: string
    kijun: string
    senkouA: string
    senkouB: string
    chikou: string
    cloudBullish: string
    cloudBearish: string
  }
  /**
   * SuperTrend and Parabolic SAR. `up: 'line'` draws both sides in the colour of
   * the indicator: which side of the price it is on already says which way.
   */
  supertrend: {
    up: string
    down: string
  }
  adx: {
    plusDI: string
    minusDI: string
    guide: string
  }
  oscillator: {
    zeroLine: string
  }
}

export type ChartLayoutConfig = {
  priceAxisWidth: number
  timeAxisHeight: number
  gridRows: number
  /** `0` leaves out the vertical lines and the line above the time axis. */
  gridColumns: number
  /** Height of the filled tags on the price axis. Default 16. */
  labelHeight?: number
  /** Corners of the filled tags on both axes. Default 0. */
  labelRadius?: number
  /** `false` when the host shows the names of its indicators itself. Default true. */
  indicatorTitles?: boolean
  /**
   * How much of the height the panes under the chart take, until somebody drags
   * the divider. `'fixed'` (default): 28% for all of them together. `'grow'`:
   * 24% for one and 16% for each more, up to 56%.
   */
  indicatorPanes?: 'fixed' | 'grow'
}

export type ChartTheme = {
  background: string
  grid: string
  axisText: string
  axisBackground: string
  /**
   * Text on the filled tags of the price axis. Default: white on the last price,
   * `axisBackground` on the others.
   */
  axisLabelText?: string
  upCandle: string
  downCandle: string
  crosshair: string
  /** @deprecated Not used since 3.1. Handles have the colour of their drawing. */
  selection: string
  /** @deprecated Not used since 3.1. Handles have the colour of their drawing. */
  drawingHandle: string
  /**
   * The green of what a drawing says about money: a target, a move up. Default:
   * `upCandle`. For candles that are not green and red.
   */
  drawingUp?: string
  /** The red of the same: a stop, a move down. Default: `downCandle`. */
  drawingDown?: string
  hudBg: string
  hudText: string
  fontFamilyMono: string
  /** Face of words and dates: time axis, names of lines, markers. Default: `fontFamilyMono`. */
  fontFamilyLabel?: string
  /** Their size in CSS pixels. Default: one less than `fontSizeAxis`. */
  fontSizeLabel?: number
  fontSizeAxis: number
  fontSizeHud: number
  menuZ: number
  indicator: ChartThemeIndicatorPalette
  layout: ChartLayoutConfig
}

export type ChartThemeInput = Partial<
  Omit<ChartTheme, 'indicator' | 'layout'>
> & {
  indicator?: {
    macd?: Partial<ChartThemeIndicatorPalette['macd']>
    rsi?: Partial<ChartThemeIndicatorPalette['rsi']>
    volume?: Partial<ChartThemeIndicatorPalette['volume']>
    stochastic?: Partial<ChartThemeIndicatorPalette['stochastic']>
    ichimoku?: Partial<ChartThemeIndicatorPalette['ichimoku']>
    supertrend?: Partial<ChartThemeIndicatorPalette['supertrend']>
    adx?: Partial<ChartThemeIndicatorPalette['adx']>
    oscillator?: Partial<ChartThemeIndicatorPalette['oscillator']>
  }
  layout?: Partial<ChartLayoutConfig>
}

export type PerformanceConfig = {
  maxFps: number
  enableHiDpi: boolean
  /**
   * Computes the indicators in a worker, one for all charts of a page. A
   * function makes that worker, for bundlers that do not find the one in here:
   * of a file of yours that imports `@pairlens/fast-financial-charts/worker`.
   */
  indicatorWorker: boolean | (() => Worker)
  viewportMinBars: number
}

export type ScrollHandleConfig = {
  mouseWheel?: boolean
  pressedMouseMove?: boolean
  horzTouchDrag?: boolean
}

export type ScaleHandleConfig = {
  mouseWheel?: boolean
  pinch?: boolean
  axisPressedMouseMove?: boolean
  axisDoubleClickReset?: boolean
  /**
   * Glide wheel zoom toward its target instead of snapping per event
   * (default true). A burst of mouse notches compounds into one eased motion;
   * a trackpad stream is smoothed by well under a frame.
   */
  smoothWheel?: boolean
}

export type KineticScrollConfig = {
  touch?: boolean
  mouse?: boolean
}

export type DrawingToolMode = 'sticky' | 'single-use'

export type InteractionConfig = {
  wheelZoom: boolean
  dragPan: boolean
  keyboardShortcuts: boolean
  drawingSnap: boolean
  drawingToolMode: DrawingToolMode
  handleScroll?: ScrollHandleConfig
  handleScale?: ScaleHandleConfig
  kineticScroll?: KineticScrollConfig
}

/** Localization & custom formatters. */
export type LocaleConfig = {
  /** BCP 47 locale string for date formatting (e.g. 'en-US', 'de-DE') */
  locale?: string
  /** Custom formatter for price values on the Y axis and crosshair */
  priceFormatter?: (price: number) => string
  /**
   * Custom formatter for the crosshair time readout. Time-axis tick labels come
   * from `timeScale.tickMarkFormatter`, which is told which calendar boundary
   * each tick sits on.
   */
  timeFormatter?: (time: number) => string
  /** The words in drawings. English without them. */
  drawingWords?: Partial<DrawingWords>
}

export type CrosshairMode = 'normal' | 'magnet' | 'hidden'

export type CrosshairLineConfig = {
  color?: string
  width?: number
  style?: 'solid' | 'dashed' | 'dotted'
  visible?: boolean
  labelVisible?: boolean
  labelBackgroundColor?: string
}

export type CrosshairConfig = {
  mode?: CrosshairMode
  vertLine?: CrosshairLineConfig
  horzLine?: CrosshairLineConfig
}

export type WatermarkConfig = {
  text?: string
  color?: string
  fontSize?: number
  fontFamily?: string
  fontWeight?: string
  horzAlign?: 'left' | 'center' | 'right'
  vertAlign?: 'top' | 'center' | 'bottom'
  visible?: boolean
}

export type ChartContextMenuPayload = {
  x: number
  y: number
  clientX: number
  clientY: number
  nearestBar: ChartBar | null
  nearestDrawing: DrawingObject | null
  selectedDrawingId: string | null
}

export type ChartHudPayload = {
  hoveredBar: ChartBar | null
  hoveredDrawing: DrawingObject | null
  /** The hovered custom series bar (if any custom series is at the pointer position) */
  hoveredCustomBar: CustomSeriesBar | null
  /** The id of the hovered custom series (if any) */
  hoveredCustomSeriesId: string | null
}

/** Payload for mouse-based chart events (click, crosshairMove). */
export type MouseEventParams = {
  /** Timestamp of the nearest bar at the pointer position */
  time: number | null
  /** Screen coordinates (relative to chart element) */
  point: { x: number; y: number }
  /** The nearest bar's close price */
  price: number | null
  /** The nearest bar (full OHLCV data) */
  seriesData: ChartBar | null
}

/** Payload for visible time range changes. */
export type VisibleTimeRangeChangePayload = {
  /** Viewport indices */
  viewport: ChartViewport
  /** Timestamp of the first visible bar (null if no bars visible) */
  from: number | null
  /** Timestamp of the last visible bar (null if no bars visible) */
  to: number | null
}

/** Payload for chart size changes. */
export type SizeChangePayload = {
  width: number
  height: number
}

export type ChartEvent =
  | { type: 'contextmenu'; payload: ChartContextMenuPayload }
  | { type: 'hover'; payload: ChartHudPayload }
  | { type: 'hudUpdate'; payload: ChartHudPayload }
  | { type: 'click'; payload: MouseEventParams }
  | { type: 'dblclick'; payload: MouseEventParams }
  | { type: 'crosshairMove'; payload: MouseEventParams }
  | { type: 'visibleTimeRangeChange'; payload: VisibleTimeRangeChangePayload }
  | { type: 'sizeChange'; payload: SizeChangePayload }
  | {
      type: 'selectionChange'
      payload: {
        drawingId: string | null
        drawing: DrawingObject | null
      }
    }
  /** A tool is in hand: where the pointer is with it. Null once it is not. */
  | { type: 'drawingPlacing'; payload: DrawingPlacing | null }
  /**
   * Where the selected drawing is, or the one whose words are being written.
   * After the frame in which that changed.
   */
  | { type: 'drawingPlaceChange'; payload: DrawingPlace | null }
  /**
   * Somebody wants to write: a text was placed, or a drawing that can have
   * words or a name was double-clicked. A new one says what every text starts
   * with, which nobody wants to keep.
   */
  | {
      type: 'drawingWordsRequest'
      payload: { drawingId: string; text: string; isNew: boolean }
    }
  | {
      type: 'drawingsChange'
      payload: {
        drawings: Array<DrawingObject>
        reason: string
      }
    }
  | {
      type: 'indicatorsChange'
      payload: {
        indicators: Array<IndicatorInstance>
      }
    }
  | {
      type: 'stateChange'
      payload: {
        reason: ChartStateChangeReason
      }
    }
  | {
      type: 'indicatorComputeComplete'
      payload: {
        indicatorId: string
        valuesCount: number
      }
    }

/** An event as `getEvents` tells it. */
export type ChartEventLogEntry = ChartEvent & {
  /** When it last happened, in ms. */
  at: number
  /** How often since the last read. Presses are told one by one, so 1. */
  count: number
}

export type ChartEventLog = {
  /** Oldest first. */
  events: Array<ChartEventLogEntry>
  /** Presses that were too many to keep. The oldest go first. */
  missed: number
}
