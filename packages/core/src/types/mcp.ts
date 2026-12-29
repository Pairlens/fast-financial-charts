import type { Chart } from './chart'
import type {
  BarAppendUpdate,
  ChartSeriesInput,
  ChartType,
  SeriesReplaceUpdate,
  TickUpdate,
  Timeframe,
} from './data'
import type {
  DrawingLayers,
  DrawingObject,
  DrawingRoomRequest,
  DrawingStep,
  DrawingToolType,
} from './drawings'
import type {
  IndicatorComputation,
  IndicatorInstance,
  IndicatorInstanceInput,
  IndicatorPane,
  IndicatorParams,
} from './indicators'
import type { CustomSeriesBar, CustomSeriesInput } from './custom-series'
import type { SeriesPrimitiveInput } from './primitives'
import type {
  ChartEvent,
  ChartTheme,
  ChartThemeInput,
  PerformanceConfig,
} from './theme'
import type { ChartViewport, CompareMode, PriceScaleMode } from './viewport'

export type SnapshotOptions = {
  includeSeries?: boolean
  includeIndicatorValues?: boolean
}

export type ChartSnapshotLite = {
  timeframe: Timeframe
  compareMode: CompareMode
  chartType: ChartType
  priceScaleMode: PriceScaleMode
  viewport: ChartViewport
  indicators: Array<IndicatorInstance>
  drawings: Array<DrawingObject>
  selectedDrawingId: string | null
  activeTool: DrawingToolType | null
  hoveredBarTs: number | null
  performance: PerformanceConfig
  theme: ChartTheme
  seriesCount: number
  // Populated by the engine (undo/redo stacks live there, not in the store);
  // absent on store-built snapshots.
  canUndo?: boolean
  canRedo?: boolean
}

export type ChartCommand =
  | { type: 'addIndicator'; payload: IndicatorInstanceInput }
  | { type: 'removeIndicator'; payload: { id: string } }
  | { type: 'removeAllIndicators'; payload?: Record<string, never> }
  | { type: 'addDrawing'; payload: Omit<DrawingObject, 'id'> & { id?: string } }
  | {
      type: 'updateDrawing'
      payload: { id: string; patch: Partial<DrawingObject> }
    }
  | { type: 'removeDrawing'; payload: { id: string } }
  | { type: 'clearDrawings'; payload?: Record<string, never> }
  // Wholesale replace of the drawing set (persistence restore, pair switch).
  // resetHistory clears the undo/redo stacks so undo can't resurrect the
  // previous symbol's drawings across a restore boundary.
  | {
      type: 'setDrawings'
      payload: { drawings: Array<DrawingObject>; resetHistory?: boolean }
    }
  | { type: 'selectDrawing'; payload: { id: string | null } }
  /** The same once more, a little beside it. The answer is the new one. */
  | { type: 'duplicateDrawing'; payload: { id: string } }
  /** The order they are drawn in, and which are behind the candles. */
  | { type: 'arrangeDrawings'; payload: DrawingLayers }
  | { type: 'stepDrawing'; payload: { id: string; to: DrawingStep } }
  // For the host's own list, toolbar and fields. None of these changes a
  // drawing, and null takes each of them back.
  /** Shows an order nobody has decided on yet. */
  | { type: 'previewArrangement'; payload: DrawingLayers | null }
  /** Shows a drawing that is not there. */
  | { type: 'previewDrawing'; payload: DrawingObject | null }
  /** Shows a drawing as if the pointer was on it. */
  | { type: 'highlightDrawing'; payload: { id: string | null } }
  /**
   * Shows a drawing or an indicator as if it was still being drawn. A share of
   * 0 is nothing yet, 1 is all of it. The answer has the place of the pen.
   */
  | { type: 'showPartDrawn'; payload: { id: string; share: number } }
  /** Leaves out the words of a drawing while a field stands in their place. */
  | { type: 'writeInDrawing'; payload: { id: string | null } }
  | { type: 'getDrawingPlace'; payload: { id: string } }
  /** Where something small can stand beside a drawing and hide few candles. */
  | { type: 'findDrawingRoom'; payload: DrawingRoomRequest }
  // The tool in hand, for a host that has its own way to say where a point
  // goes, like a crosshair under a thumb.
  | { type: 'aimDrawing'; payload: { x: number; y: number } | null }
  | { type: 'placeDrawingPoint'; payload: { x: number; y: number } }
  | { type: 'takeBackDrawingPoint'; payload?: Record<string, never> }
  | { type: 'finishDrawing'; payload?: Record<string, never> }
  /** What is being made goes away, and the tool stays. */
  | { type: 'dropDrawing'; payload?: Record<string, never> }
  | { type: 'setViewport'; payload: ChartViewport }
  | { type: 'scrollToLatest'; payload?: { bars?: number } }
  | { type: 'setCompareMode'; payload: { compareMode: CompareMode } }
  | {
      type: 'setChartType'
      payload: {
        chartType: ChartType
      }
    }
  | { type: 'getVisibleData'; payload?: { limit?: number } }
  | { type: 'getChartState'; payload?: Record<string, never> }
  | { type: 'getIndicatorValue'; payload: { id: string; ts?: number } }
  | { type: 'getDrawingState'; payload?: Record<string, never> }
  | { type: 'applyTick'; payload: TickUpdate }
  | { type: 'applyTicks'; payload: { updates: Array<TickUpdate> } }
  | { type: 'appendBar'; payload: BarAppendUpdate }
  | { type: 'replaceSeries'; payload: SeriesReplaceUpdate }
  // TradingView-style best bid/ask quote lines. Imperative like applyTicks —
  // quotes update at book cadence and must not churn React props. null clears.
  | { type: 'setQuoteLines'; payload: { bid: number; ask: number } | null }
  | {
      type: 'setActiveTool'
      payload: {
        tool: DrawingToolType | null
        meta?: Record<string, unknown>
      }
    }
  | { type: 'getCapabilities'; payload?: Record<string, never> }
  | { type: 'subscribeEvents'; payload: { events: Array<ChartEvent['type']> } }
  | {
      type: 'unsubscribeEvents'
      payload: { events: Array<ChartEvent['type']>; subscriptionId?: string }
    }
  /** What happened since the last time this was asked, of what was subscribed to. */
  | { type: 'getEvents'; payload?: { subscriptionId?: string } }
  | { type: 'screenshot'; payload?: Record<string, never> }
  | { type: 'undo'; payload?: Record<string, never> }
  | { type: 'redo'; payload?: Record<string, never> }
  | {
      type: 'updateIndicator'
      payload: {
        id: string
        params?: IndicatorParams
        color?: string
        visible?: boolean
        pane?: IndicatorPane
      }
    }
  | { type: 'setTheme'; payload: { theme: ChartThemeInput } }
  | { type: 'setPriceScaleMode'; payload: { mode: PriceScaleMode } }
  | { type: 'fitContent'; payload?: Record<string, never> }
  | {
      type: 'scrollToPosition'
      payload: { barIndex: number; animated?: boolean }
    }
  | { type: 'priceToCoordinate'; payload: { price: number } }
  | { type: 'coordinateToPrice'; payload: { y: number } }
  | { type: 'timeToCoordinate'; payload: { ts: number } }
  | { type: 'coordinateToTime'; payload: { x: number } }
  | {
      type: 'getData'
      payload?: { seriesId?: string; limit?: number; offset?: number }
    }
  | { type: 'getDataByIndex'; payload: { index: number; seriesId?: string } }
  | { type: 'popBars'; payload: { count: number; seriesId?: string } }
  | { type: 'getSeriesOrder'; payload?: Record<string, never> }
  | { type: 'setSeriesOrder'; payload: { orderedIds: Array<string> } }
  | {
      type: 'takeScreenshot'
      payload?: { includeCrosshair?: boolean; includeOverlays?: boolean }
    }
  | {
      type: 'addPane'
      payload?: {
        id?: string
        stretchFactor?: number
        minHeight?: number
        label?: string
      }
    }
  | { type: 'removePane'; payload: { id: string } }
  | { type: 'swapPanes'; payload: { paneId1: string; paneId2: string } }
  | {
      type: 'updatePane'
      payload: {
        id: string
        patch: { stretchFactor?: number; minHeight?: number; label?: string }
      }
    }
  | { type: 'getPaneLayout'; payload?: Record<string, never> }
  | { type: 'addPrimitive'; payload: SeriesPrimitiveInput }
  | { type: 'removePrimitive'; payload: { id: string } }
  | { type: 'listPrimitives'; payload?: Record<string, never> }
  | { type: 'addCustomSeries'; payload: CustomSeriesInput }
  | { type: 'removeCustomSeries'; payload: { id: string } }
  | {
      type: 'updateCustomSeriesData'
      payload: { id: string; bars: Array<CustomSeriesBar> }
    }
  | { type: 'listCustomSeries'; payload?: Record<string, never> }

export type ChartCommandResult = {
  ok: boolean
  result?: unknown
  error?: string
}

export type ChartSnapshot = {
  timeframe: ChartSnapshotLite['timeframe']
  compareMode: ChartSnapshotLite['compareMode']
  chartType: ChartSnapshotLite['chartType']
  priceScaleMode: ChartSnapshotLite['priceScaleMode']
  viewport: ChartSnapshotLite['viewport']
  series: Array<ChartSeriesInput>
  indicators: ChartSnapshotLite['indicators']
  indicatorResults: Array<IndicatorComputation>
  drawings: ChartSnapshotLite['drawings']
  selectedDrawingId: ChartSnapshotLite['selectedDrawingId']
  activeTool: ChartSnapshotLite['activeTool']
  hoveredBarTs: ChartSnapshotLite['hoveredBarTs']
  performance: ChartSnapshotLite['performance']
  theme: ChartSnapshotLite['theme']
  canUndo?: ChartSnapshotLite['canUndo']
  canRedo?: ChartSnapshotLite['canRedo']
}

export type ChartCapabilities = {
  chartTypes: Array<ChartType>
  compareModes: Array<'indexed' | 'price' | 'dual-axis'>
  priceScaleModes: Array<PriceScaleMode>
  drawingTools: Array<string>
  indicatorTypes: Array<string>
}

export type MCPToolSchema = {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, unknown>
    required?: Array<string>
    additionalProperties?: boolean
  }
}

export type ScreenshotOptions = {
  /** Include the crosshair layer in the screenshot (default true) */
  includeCrosshair?: boolean
  /** Include indicator overlays in the screenshot (default true) */
  includeOverlays?: boolean
  /** Output format (default 'dataUrl') */
  format?: 'dataUrl'
}

/** The chart as tools an agent can call. */
export type ChartMCP = {
  getSchema: () => Array<MCPToolSchema>
  execute: (toolName: string, params: unknown) => unknown
  /** The chart the tools work on. Null while there is none. */
  bindChart: (chart: Chart | null) => void
}
