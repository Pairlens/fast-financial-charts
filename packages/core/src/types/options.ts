import type { CustomSeriesDefinition, CustomSeriesInput } from './custom-series'
import type { ChartSeriesInput, ChartType, Timeframe } from './data'
import type {
  DrawingChangeReason,
  DrawingMark,
  DrawingObject,
  DrawingShapeDefinition,
  DrawingStyleDefaults,
  DrawingToolType,
} from './drawings'
import type {
  IndicatorDefinition,
  IndicatorInstance,
  IndicatorInstanceInput,
} from './indicators'
import type { ChartSnapshotLite } from './mcp'
import type { PaneInput } from './panes'
import type { SeriesPrimitiveInput } from './primitives'
import type {
  ChartContextMenuPayload,
  ChartEvent,
  ChartHudPayload,
  ChartThemeInput,
  CrosshairConfig,
  InteractionConfig,
  LocaleConfig,
  MouseEventParams,
  PerformanceConfig,
  SizeChangePayload,
  VisibleTimeRangeChangePayload,
  WatermarkConfig,
} from './theme'
import type {
  ChartViewport,
  ChartViewportPreset,
  CompareMode,
  PriceScaleConfig,
  PriceScaleMode,
  TimeScaleConfig,
} from './viewport'

export type ChartPluginConfig = {
  indicators?: Array<IndicatorDefinition>
  drawings?: Array<DrawingShapeDefinition>
  primitives?: Array<SeriesPrimitiveInput>
  customSeries?: Array<CustomSeriesDefinition>
}

export type BaselineConfig = {
  /** Left out, the base is the middle of the plot. */
  baseValue?: number
  topFillColor?: string
  bottomFillColor?: string
  topLineColor?: string
  bottomLineColor?: string
  lineWidth?: number
}

export type HistogramConfig = {
  baseValue?: number
}

/**
 * Everything a chart can be told, and everything it tells.
 *
 * `createChart` takes all of it, `chart.setOptions` any part of it. An option
 * that is there but `undefined` goes back to its default.
 *
 * Some of it the chart changes too: people draw, scroll and pick tools, agents
 * add indicators. Those options say what to show from now on and hold nothing
 * down. The callback next to each one tells what the chart or its user changed,
 * and never what you have just set yourself.
 */
export type ChartOptions = {
  /** The first one gives the chart its time axis, the others are compared. */
  series: Array<ChartSeriesInput>
  timeframe: Timeframe
  chartType?: ChartType
  compareMode?: CompareMode
  priceScaleMode?: PriceScaleMode
  /** Its `mode` wins over `priceScaleMode`. */
  priceScale?: PriceScaleConfig
  timeScale?: TimeScaleConfig
  baselineConfig?: BaselineConfig
  histogramConfig?: HistogramConfig
  watermark?: WatermarkConfig
  crosshairConfig?: CrosshairConfig
  localization?: LocaleConfig
  /** Changed by the chart too: see `onIndicatorsChange`. */
  indicators?: Array<IndicatorInstanceInput>
  /** Changed by the chart too: see `onDrawingsChange`. */
  drawings?: Array<DrawingObject>
  /**
   * A sign on some drawings, by their id: a bell on one that somebody has an
   * alert for. The chart does nothing else with it.
   */
  drawingMarks?: Record<string, DrawingMark>
  /** Last-used style per tool, applied to newly created drawings. */
  drawingStyleDefaults?: DrawingStyleDefaults
  /** Changed by the chart too: see `onActiveToolChange`. */
  activeTool?: DrawingToolType | null
  /** The bars on screen. Changed by the chart too: see `onViewportChange`. */
  viewport?: ChartViewport
  /** What a chart opens with that was not given a `viewport`. */
  defaultViewport?: ChartViewportPreset
  theme?: ChartThemeInput
  performance?: Partial<PerformanceConfig>
  interaction?: Partial<InteractionConfig>
  /** Read once, when the chart is made. */
  plugins?: ChartPluginConfig
  /** Panes below the chart, next to those the indicators bring. */
  panes?: Array<PaneInput>
  /** Series drawn by a definition of your own, see `plugins.customSeries`. */
  customSeries?: Array<CustomSeriesInput>
  /** At least this long between two calls of `onSnapshot`, in ms (100). */
  snapshotThrottleMs?: number

  onViewportChange?: (next: ChartViewport) => void
  onDrawingsChange?: (
    next: Array<DrawingObject>,
    reason: DrawingChangeReason,
  ) => void
  onIndicatorsChange?: (next: Array<IndicatorInstance>) => void
  onActiveToolChange?: (tool: DrawingToolType | null) => void
  /** A text was placed or double-clicked: ask for its words. */
  onRequestTextInput?: (drawingId: string, currentText: string) => void
  onEvent?: (event: ChartEvent) => void
  onContextMenu?: (payload: ChartContextMenuPayload) => void
  /** With every move of the pointer. `chart.hud` tells once per frame. */
  onHudUpdate?: (payload: ChartHudPayload) => void
  onClick?: (params: MouseEventParams) => void
  onDblClick?: (params: MouseEventParams) => void
  onCrosshairMove?: (params: MouseEventParams) => void
  onVisibleTimeRangeChange?: (payload: VisibleTimeRangeChangePayload) => void
  onSizeChange?: (payload: SizeChangePayload) => void
  onSnapshot?: (snapshot: ChartSnapshotLite) => void
}
