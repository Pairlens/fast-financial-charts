import type { CustomSeriesBar, CustomSeriesInput } from './custom-series'
import type {
  BarAppendUpdate,
  ChartBar,
  SeriesReplaceUpdate,
  TickUpdate,
} from './data'
import type { IndicatorDefinition, IndicatorType } from './indicators'
import type {
  ChartCapabilities,
  ChartCommand,
  ChartCommandResult,
  ChartSnapshot,
  ChartSnapshotLite,
  ScreenshotOptions,
  SnapshotOptions,
} from './mcp'
import type { ChartOptions } from './options'
import type { MultiPaneLayout, PaneConfig, PaneInput } from './panes'
import type { SeriesPrimitiveInput } from './primitives'
import type { ChartEvent, ChartHudPayload } from './theme'

/**
 * Something that changes by itself and can be asked and listened to. The value
 * is the same object until it changes, which is what React's
 * `useSyncExternalStore`, Svelte's `createSubscriber` and Solid's signals need.
 */
export type ChartSource<Value> = {
  readonly get: () => Value
  /** Calls when there is something new to `get`. Returns how to stop that. */
  readonly subscribe: (listener: () => void) => () => void
}

/** The best bid and ask, drawn as two lines. */
export type QuoteLines = { bid: number; ask: number }

/**
 * A chart on the page. All of these may be taken out of it
 * (`const { applyTick } = chart`), and called when the chart is gone: they do
 * nothing then, and answer that there is nothing.
 */
export type Chart = {
  /**
   * Changes the options that are given and leaves the others as they are. One
   * that is `undefined` goes back to its default.
   */
  setOptions: (options: Partial<ChartOptions>) => void
  /**
   * For a component around a chart: takes all of its options, as often as it
   * renders. New objects that say what the last ones did change nothing, one
   * that is not in there any more goes back to its default, and what the chart
   * has told of itself may come back late.
   */
  sync: (options: ChartOptions) => void
  /** Takes the chart off the page and gives everything back. */
  destroy: () => void

  // ── Data ──

  /** A trade. It moves the last bar, or opens the next one. */
  applyTick: (update: TickUpdate) => void
  applyTicks: (updates: Array<TickUpdate>) => void
  appendBar: (update: BarAppendUpdate) => void
  setSeries: (update: SeriesReplaceUpdate) => void
  /** Get all bars for a series (or primary series if no id provided) */
  data: (seriesId?: string) => Array<ChartBar>
  /** Get a specific bar by index */
  dataByIndex: (index: number, seriesId?: string) => ChartBar | null
  /** Remove the last N bars from a series */
  pop: (count: number, seriesId?: string) => number
  /** Get the current series rendering order */
  seriesOrder: () => Array<string>
  /** Set the series rendering order */
  setSeriesOrder: (orderedIds: Array<string>) => void
  /** The best bid and ask, as fast as an order book moves. Null hides them. */
  setQuoteLines: (quotes: QuoteLines | null) => void

  // ── What it shows and what happens on it ──

  /**
   * What the chart shows: its window, indicators, drawings, tool. Tells of a
   * change at most every `snapshotThrottleMs`, and not of new prices.
   */
  readonly state: ChartSource<ChartSnapshotLite>
  /** What is under the pointer. Tells of a change once per frame. */
  readonly hud: ChartSource<ChartHudPayload>
  getSnapshot: (options?: SnapshotOptions) => ChartSnapshot | ChartSnapshotLite
  subscribe: (listener: (event: ChartEvent) => void) => () => void
  executeCommand: (command: ChartCommand) => ChartCommandResult
  getCapabilities: () => ChartCapabilities

  // ── Where things are ──

  /** Show all data in the viewport */
  fitContent: () => void
  /** Scroll to a bar index with optional animation */
  scrollToPosition: (barIndex: number, animated?: boolean) => void
  /** Convert a price value to Y pixel coordinate (null if not computable) */
  priceToCoordinate: (price: number) => number | null
  /** Convert a Y pixel coordinate to price value (null if not computable) */
  coordinateToPrice: (y: number) => number | null
  /** Convert a timestamp to X pixel coordinate (null if bar not found) */
  timeToCoordinate: (ts: number) => number | null
  /** Convert an X pixel coordinate to timestamp (null if no bars) */
  coordinateToTime: (x: number) => number | null

  // ── Pictures ──

  /** Draw everything again, now and not with the next frame */
  redraw: () => void
  /** Take a screenshot with options */
  takeScreenshot: (options?: ScreenshotOptions) => { dataUrl: string }

  // ── Panes ──

  /** Add a new user pane below the main chart */
  addPane: (input?: PaneInput) => string
  /** Remove a user pane by id */
  removePane: (paneId: string) => boolean
  /** Swap the positions of two user panes */
  swapPanes: (paneId1: string, paneId2: string) => boolean
  updatePane: (
    paneId: string,
    patch: Partial<Omit<PaneConfig, 'id'>>,
  ) => boolean
  /** Get the current pane layout and configurations */
  getPaneLayout: () => {
    panes: ReadonlyArray<PaneConfig>
    layout: MultiPaneLayout | null
    /** The chart with its axes, in CSS pixels */
    mainHeight: number
    /** All that is below it, 0 without an indicator of its own pane */
    indicatorHeight: number
  }

  // ── What you draw yourself ──

  /** Add a series primitive for custom Canvas2D rendering */
  addPrimitive: (input: SeriesPrimitiveInput) => string
  /** Remove a series primitive by id */
  removePrimitive: (id: string) => boolean
  /** List all registered primitives */
  listPrimitives: () => Array<{
    id: string
    seriesId: string
    zOrder: string
    visible: boolean
  }>
  /** Add a custom series instance */
  addCustomSeries: (input: CustomSeriesInput) => string
  /** Remove a custom series instance by id */
  removeCustomSeries: (id: string) => boolean
  /** Update bars for a custom series instance */
  updateCustomSeriesData: (id: string, bars: Array<CustomSeriesBar>) => boolean
  /** List all custom series instances */
  listCustomSeries: () => Array<{
    id: string
    type: string
    label?: string
    visible: boolean
    barCount: number
  }>
  /** Register an indicator definition at runtime (e.g. a `custom:*` indicator with an async compute) */
  registerIndicatorDefinition: (definition: IndicatorDefinition) => void
  /** Unregister an indicator definition by type (returns false when not registered) */
  unregisterIndicatorDefinition: (type: IndicatorType) => boolean
}
