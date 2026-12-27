import { SeriesStore } from '../data/series-store'
import { timeframeToMilliseconds } from '../data/tick-aggregator'
import { clampViewport, viewportFromPreset } from '../data/viewport-slicer'
import {
  patchDrawing,
  removeDrawing,
  upsertDrawing,
} from '../drawings/commands'
import { BUILT_IN_LOOKS } from '../indicators/built-in'
import { IndicatorRegistry } from '../indicators/indicator-registry'
import { sameContent } from '../options/same-content'
import {
  resolveInteractionConfig,
  resolvePerformanceConfig,
  resolveTheme,
} from '../theme/resolve-theme'
import type { ClampViewportOptions } from '../data/viewport-slicer'
import type { PriceScaleMode, TimeScaleConfig } from '../../types/viewport'
import type {
  BarAppendUpdate,
  ChartEvent,
  ChartSnapshot,
  ChartSnapshotLite,
  ChartStateChangeReason,
  ChartTheme,
  ChartThemeInput,
  ChartType,
  ChartViewport,
  CompareMode,
  DrawingChangeReason,
  DrawingObject,
  DrawingStyleDefaults,
  DrawingToolType,
  ChartOptions,
  IndicatorComputation,
  IndicatorDefinition,
  IndicatorInstance,
  IndicatorInstanceInput,
  IndicatorLook,
  InteractionConfig,
  PerformanceConfig,
  SeriesReplaceUpdate,
  SnapshotOptions,
  TickUpdate,
  Timeframe,
} from '../../types'

export type ChartStoreState = {
  timeframe: Timeframe
  compareMode: CompareMode
  chartType: ChartType
  priceScaleMode: PriceScaleMode
  viewport: ChartViewport
  indicators: Array<IndicatorInstance>
  indicatorResults: Map<string, IndicatorComputation>
  drawings: Array<DrawingObject>
  selectedDrawingId: string | null
  activeTool: DrawingToolType | null
  activeToolMeta: Record<string, unknown> | null
  hoveredBarTs: number | null
}

/**
 * How far a new window may go into the time to come: to where the chart rests
 * (the last bar and `rightOffset`), no further than it goes already, or as far
 * as somebody scrolls.
 */
export type ViewportReach = 'rest' | 'here' | 'free'

export type ChartStoreListener = {
  /** `onlyLastBars`: ticks changed bars that were there, and added none. */
  onStateChange?: (reason: ChartStateChangeReason, onlyLastBars: boolean) => void
  onEvent?: (event: ChartEvent) => void
  onDrawingsChange?: (
    drawings: Array<DrawingObject>,
    reason: DrawingChangeReason,
  ) => void
  onViewportChange?: (viewport: ChartViewport) => void
}

const DEFAULT_COMPARE_MODE: CompareMode = 'indexed'

const DEFAULT_CHART_TYPE: ChartType = 'candles'

const DEFAULT_PRICE_SCALE_MODE: PriceScaleMode = 'normal'

const defaultSnapshotOptions: Required<SnapshotOptions> = {
  includeSeries: false,
  includeIndicatorValues: false,
}

const createIndicatorId = (): string => {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }

  return `ind_${Math.random().toString(36).slice(2, 12)}`
}

const normalizeIndicatorInput = (
  input: IndicatorInstanceInput,
): IndicatorInstance => {
  const colors: Record<string, string> = {
    EMA: '#4aa8ff',
    SMA: '#ffb020',
    RSI: '#8b7dff',
    MACD: '#00d084',
    BollingerBands: '#f86f9f',
    VWAP: '#00c7f2',
    ATR: '#ff7f50',
    Volume: '#4aa8ff',
  }

  const defaultPane =
    input.type === 'RSI' ||
    input.type === 'MACD' ||
    input.type === 'ATR' ||
    input.type === 'Volume'
      ? 'separate'
      : 'overlay'

  // If a paneId is set, the pane field should reflect a non-overlay assignment
  const resolvedPane = input.paneId ? input.paneId : (input.pane ?? defaultPane)

  return {
    id: input.id ?? createIndicatorId(),
    type: input.type,
    seriesId: input.seriesId,
    params: input.params ?? {},
    pane: resolvedPane,
    ...(input.paneId ? { paneId: input.paneId } : {}),
    color: input.color ?? colors[input.type] ?? '#4aa8ff',
    visible: input.visible ?? true,
  }
}

const plainPerformanceOf = (config: PerformanceConfig): PerformanceConfig => ({
  ...config,
  indicatorWorker: Boolean(config.indicatorWorker),
})

export class ChartStore {
  private readonly listeners = new Set<ChartStoreListener>()

  readonly indicatorRegistry = new IndicatorRegistry<
    IndicatorLook & Partial<IndicatorDefinition>
  >(BUILT_IN_LOOKS)

  readonly seriesStore: SeriesStore

  private themeState: ChartTheme

  private performanceState: PerformanceConfig

  /** For snapshots, which are plain: a function that makes a worker is a `true`. */
  private plainPerformance: PerformanceConfig

  private interactionState: InteractionConfig

  private state: ChartStoreState

  private viewportClampOptions: ClampViewportOptions = {}

  private drawingStyleDefaultsState: DrawingStyleDefaults = {}

  constructor(options: ChartOptions) {
    this.seriesStore = new SeriesStore(options.series)
    this.themeState = resolveTheme(options.theme)
    this.performanceState = resolvePerformanceConfig(options.performance)
    this.plainPerformance = plainPerformanceOf(this.performanceState)
    this.interactionState = resolveInteractionConfig(options.interaction)
    this.updateDrawingStyleDefaults(options.drawingStyleDefaults)
    this.updateTimeScale(options.timeScale)

    this.state = {
      timeframe: options.timeframe,
      compareMode: options.compareMode ?? DEFAULT_COMPARE_MODE,
      chartType: options.chartType ?? DEFAULT_CHART_TYPE,
      priceScaleMode:
        options.priceScale?.mode ??
        options.priceScaleMode ??
        DEFAULT_PRICE_SCALE_MODE,
      viewport:
        options.viewport ??
        viewportFromPreset(
          this.primaryLength(),
          options.defaultViewport ?? { type: 'last-bars', bars: 120 },
          options.timeScale?.rightOffset ?? 0,
        ),
      indicators: this.namedIndicators(options.indicators ?? [], []),
      indicatorResults: new Map(),
      drawings: (options.drawings ?? []).slice(),
      selectedDrawingId: null,
      activeTool: options.activeTool ?? null,
      activeToolMeta: null,
      hoveredBarTs: null,
    }

    for (const plugin of options.plugins?.indicators ?? []) {
      this.indicatorRegistry.register(plugin)
    }
  }

  get theme(): ChartTheme {
    return this.themeState
  }

  get performance(): PerformanceConfig {
    return this.performanceState
  }

  get interaction(): InteractionConfig {
    return this.interactionState
  }

  get drawingStyleDefaults(): DrawingStyleDefaults {
    return this.drawingStyleDefaultsState
  }

  // Silent update: defaults only affect drawings created later, so no
  // state-change emit (nothing on screen changes).
  updateDrawingStyleDefaults(defaults?: DrawingStyleDefaults): void {
    this.drawingStyleDefaultsState = defaults ?? {}
  }

  subscribe(listener: ChartStoreListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  emitStateChange(reason: ChartStateChangeReason, onlyLastBars = false): void {
    for (const listener of this.listeners) {
      listener.onStateChange?.(reason, onlyLastBars)
    }

    this.emitEvent({
      type: 'stateChange',
      payload: { reason },
    })
  }

  emitEvent(event: ChartEvent): void {
    for (const listener of this.listeners) {
      listener.onEvent?.(event)
    }
  }

  private emitDrawingsChange(reason: DrawingChangeReason): void {
    const drawings = this.state.drawings.slice()
    for (const listener of this.listeners) {
      listener.onDrawingsChange?.(drawings, reason)
    }

    this.emitEvent({
      type: 'drawingsChange',
      payload: {
        drawings,
        reason,
      },
    })
  }

  private emitViewportChange(): void {
    const viewport = { ...this.state.viewport }
    for (const listener of this.listeners) {
      listener.onViewportChange?.(viewport)
    }
  }

  getStateRef(): Readonly<ChartStoreState> {
    return this.state
  }

  getState(): ChartStoreState {
    return {
      ...this.state,
      viewport: { ...this.state.viewport },
      indicators: this.state.indicators.slice(),
      indicatorResults: new Map(this.state.indicatorResults),
      drawings: this.state.drawings.slice(),
    }
  }

  getTimeframeMs(): number {
    return timeframeToMilliseconds(this.state.timeframe)
  }

  setHoveredBar(ts: number | null): void {
    this.state.hoveredBarTs = ts
  }

  setActiveTool(
    tool: DrawingToolType | null,
    meta?: Record<string, unknown> | null,
  ): void {
    this.state.activeTool = tool
    this.state.activeToolMeta = meta ?? null
    this.emitStateChange('tool')
  }

  setSelectedDrawingId(id: string | null): void {
    if (this.state.selectedDrawingId === id) return
    this.state.selectedDrawingId = id
    const drawing = id
      ? (this.state.drawings.find((d) => d.id === id) ?? null)
      : null
    this.emitEvent({
      type: 'selectionChange',
      payload: { drawingId: id, drawing },
    })
    this.emitStateChange('selection')
  }

  setViewport(
    nextViewport: ChartViewport,
    reach: ViewportReach = 'free',
  ): void {
    this.state.viewport = this.clamp(nextViewport, reach)
    this.emitViewportChange()
    this.emitStateChange('viewport')
  }

  private clamp(viewport: ChartViewport, reach: ViewportReach): ChartViewport {
    return clampViewport(
      viewport,
      this.primaryLength(),
      this.performanceState.viewportMinBars,
      {
        ...this.viewportClampOptions,
        furthest:
          reach === 'free'
            ? Number.POSITIVE_INFINITY
            : reach === 'here'
              ? this.state.viewport.endIndex
              : undefined,
      },
    )
  }

  private primaryLength(): number {
    return this.seriesStore.getPrimarySeriesRef()?.bars.length ?? 0
  }

  /** Whether the window goes on after the place where the chart rests. */
  private isAhead(): boolean {
    const rightOffset = this.viewportClampOptions.rightOffset ?? 0
    return this.state.viewport.endIndex > this.primaryLength() - 1 + rightOffset
  }

  /**
   * Move along with the bars that were added, as long as the last one was on
   * screen. Whoever looks at the past, stays there.
   */
  private followNewBars(lengthBefore: number): void {
    const added = this.primaryLength() - lengthBefore
    const { startIndex, endIndex } = this.state.viewport
    if (added <= 0 || endIndex <= lengthBefore - 2) return
    this.setViewport({
      startIndex: startIndex + added,
      endIndex: endIndex + added,
    })
  }

  scrollToLatest(bars?: number): void {
    const primaryBars = this.seriesStore.getPrimarySeriesRef()?.bars ?? []
    const totalBars = primaryBars.length
    if (totalBars === 0) {
      return
    }

    const rightOffset = this.viewportClampOptions.rightOffset ?? 0
    const span =
      bars ?? this.state.viewport.endIndex - this.state.viewport.startIndex + 1
    const endIndex = totalBars - 1 + rightOffset
    const startIndex = Math.max(0, endIndex - Math.max(1, span) + 1)

    this.state.viewport = {
      startIndex,
      endIndex,
    }

    this.emitViewportChange()
    this.emitStateChange('viewport')
  }

  setCompareMode(compareMode: CompareMode = DEFAULT_COMPARE_MODE): void {
    if (this.state.compareMode === compareMode) {
      return
    }

    this.state.compareMode = compareMode
    this.emitStateChange('data')
  }

  setChartType(type: ChartType = DEFAULT_CHART_TYPE): void {
    if (this.state.chartType === type) {
      return
    }

    this.state.chartType = type
    this.emitStateChange('data')
  }

  setTimeframe(timeframe: Timeframe): void {
    if (this.state.timeframe === timeframe) {
      return
    }

    this.state.timeframe = timeframe
  }

  setPriceScaleMode(mode: PriceScaleMode = DEFAULT_PRICE_SCALE_MODE): void {
    if (this.state.priceScaleMode === mode) {
      return
    }

    this.state.priceScaleMode = mode
    this.emitStateChange('data')
  }

  replaceSeries(update: SeriesReplaceUpdate, keepsKnownBars = false): void {
    const ahead = this.isAhead()
    this.seriesStore.replaceSeries(update, keepsKnownBars)
    this.state.viewport = this.clamp(
      this.state.viewport,
      ahead ? 'free' : 'rest',
    )

    this.emitStateChange('data')
  }

  appendBar(
    update: BarAppendUpdate,
    options?: { autoScroll?: boolean },
  ): void {
    const lengthBefore = this.primaryLength()
    this.seriesStore.appendBar(update)
    if (options?.autoScroll ?? true) this.followNewBars(lengthBefore)
    this.emitStateChange('data')
  }

  applyTick(
    update: TickUpdate,
    options?: { autoScroll?: boolean },
  ): { appended: boolean; changedIndex: number } {
    const lengthBefore = this.primaryLength()
    const result = this.seriesStore.applyTick(update, this.state.timeframe)
    if (options?.autoScroll ?? true) this.followNewBars(lengthBefore)

    this.emitStateChange('data', !result.appended)

    return result
  }

  applyTicks(
    updates: Array<TickUpdate>,
    options?: { autoScroll?: boolean },
  ): { appended: number; changed: number } {
    const lengthBefore = this.primaryLength()
    let appended = 0

    for (const update of updates) {
      const result = this.seriesStore.applyTick(update, this.state.timeframe)
      if (result.appended) {
        appended += 1
      }
    }

    if (options?.autoScroll ?? true) this.followNewBars(lengthBefore)

    this.emitStateChange('data', appended === 0)

    return {
      appended,
      changed: updates.length,
    }
  }

  /**
   * Indicators that come without an id take over that of the same type which
   * was in their place. A list written down anew for every change would lose
   * the values that are on screen each time.
   */
  private namedIndicators(
    inputs: Array<IndicatorInstanceInput>,
    before: Array<IndicatorInstance>,
  ): Array<IndicatorInstance> {
    const taken = new Set(inputs.map((input) => input.id))
    return inputs.map((input, index) => {
      const old = before.at(index)
      const isTheSame =
        old !== undefined && old.type === input.type && !taken.has(old.id)
      return normalizeIndicatorInput(
        input.id === undefined && isTheSame ? { ...input, id: old.id } : input,
      )
    })
  }

  setIndicators(nextIndicators: Array<IndicatorInstanceInput>): void {
    const next = this.namedIndicators(nextIndicators, this.state.indicators)
    if (sameContent(next, this.state.indicators)) return
    this.state.indicators = next
    for (const [id, result] of this.state.indicatorResults) {
      const next = this.state.indicators.find((item) => item.id === id)
      if (!next || next.type !== result.indicator.type) {
        this.state.indicatorResults.delete(id)
      }
    }
    this.emitEvent({
      type: 'indicatorsChange',
      payload: {
        indicators: this.state.indicators.slice(),
      },
    })
    this.emitStateChange('indicator-config')
  }

  addIndicator(indicator: IndicatorInstanceInput): IndicatorInstance {
    const normalized = normalizeIndicatorInput(indicator)
    this.state.indicators = [...this.state.indicators, normalized]
    this.emitEvent({
      type: 'indicatorsChange',
      payload: {
        indicators: this.state.indicators.slice(),
      },
    })
    this.emitStateChange('indicator-config')
    return normalized
  }

  removeIndicator(id: string): void {
    this.state.indicators = this.state.indicators.filter(
      (indicator) => indicator.id !== id,
    )
    this.state.indicatorResults.delete(id)
    this.emitEvent({
      type: 'indicatorsChange',
      payload: {
        indicators: this.state.indicators.slice(),
      },
    })
    this.emitStateChange('indicator-config')
  }

  updateIndicator(
    id: string,
    patch: {
      params?: Record<string, boolean | number | string>
      color?: string
      visible?: boolean
      pane?: string
      paneId?: string
    },
  ): void {
    const index = this.state.indicators.findIndex((ind) => ind.id === id)
    if (index === -1) return
    const existing = this.state.indicators[index]
    this.state.indicators = [
      ...this.state.indicators.slice(0, index),
      {
        ...existing,
        ...(patch.params !== undefined
          ? { params: { ...existing.params, ...patch.params } }
          : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.visible !== undefined ? { visible: patch.visible } : {}),
        ...(patch.pane !== undefined ? { pane: patch.pane } : {}),
        ...(patch.paneId !== undefined
          ? { paneId: patch.paneId, pane: patch.paneId }
          : {}),
      },
      ...this.state.indicators.slice(index + 1),
    ]
    // The values there are stay on screen until the new ones are computed.
    this.emitEvent({
      type: 'indicatorsChange',
      payload: {
        indicators: this.state.indicators.slice(),
      },
    })
    this.emitStateChange('indicator-config')
  }

  removeAllIndicators(): void {
    this.state.indicators = []
    this.state.indicatorResults.clear()
    this.emitEvent({
      type: 'indicatorsChange',
      payload: {
        indicators: [],
      },
    })
    this.emitStateChange('indicator-config')
  }

  /** Values that came in. An indicator that is gone by now stays gone. */
  addIndicatorComputations(computations: Array<IndicatorComputation>): void {
    const added = new Map(
      computations.map((computation) => [computation.indicator.id, computation]),
    )
    const results = new Map<string, IndicatorComputation>()
    let changed = false
    for (const { id } of this.state.indicators) {
      const next = added.get(id)
      const result = next ?? this.state.indicatorResults.get(id)
      if (next) changed = true
      if (result) results.set(id, result)
    }
    if (!changed) return
    this.state.indicatorResults = results
    this.emitStateChange('indicators')
  }

  /** Values that are not true any more. */
  dropIndicatorComputations(indicatorIds: Array<string>): void {
    let changed = false
    for (const id of indicatorIds) {
      if (this.state.indicatorResults.delete(id)) changed = true
    }
    if (changed) this.emitStateChange('indicators')
  }

  setDrawing(drawing: DrawingObject): void {
    this.state.drawings = upsertDrawing(this.state.drawings, drawing)
    this.emitDrawingsChange('update')
    this.emitStateChange('drawings')
  }

  addDrawing(drawing: DrawingObject): void {
    this.state.drawings = [...this.state.drawings, drawing]
    this.emitDrawingsChange('add')
    this.emitStateChange('drawings')
  }

  setDrawings(drawings: Array<DrawingObject>): void {
    this.state.drawings = drawings.slice()
    const { selectedDrawingId } = this.state
    if (!drawings.some((drawing) => drawing.id === selectedDrawingId)) {
      this.state.selectedDrawingId = null
    }
    this.emitDrawingsChange('replace')
    this.emitStateChange('drawings')
  }

  patchDrawing(id: string, patch: Partial<DrawingObject>): void {
    this.state.drawings = patchDrawing(this.state.drawings, id, patch)
    this.emitDrawingsChange('update')
    this.emitStateChange('drawings')
  }

  removeDrawing(id: string): void {
    this.state.drawings = removeDrawing(this.state.drawings, id)
    if (this.state.selectedDrawingId === id) {
      this.state.selectedDrawingId = null
    }
    this.emitDrawingsChange('remove')
    this.emitStateChange('drawings')
  }

  clearDrawings(): void {
    if (
      this.state.drawings.length === 0 &&
      this.state.selectedDrawingId === null
    ) {
      return
    }

    this.state.drawings = []
    this.state.selectedDrawingId = null
    this.emitDrawingsChange('clear')
    this.emitStateChange('drawings')
  }

  updateTheme(theme?: ChartThemeInput): void {
    this.themeState = resolveTheme(theme)
    this.emitStateChange('theme')
  }

  updatePerformanceConfig(performance?: Partial<PerformanceConfig>): void {
    this.performanceState = resolvePerformanceConfig(performance)
    this.plainPerformance = plainPerformanceOf(this.performanceState)
    this.emitStateChange('interaction')
  }

  updateInteractionConfig(interaction?: Partial<InteractionConfig>): void {
    this.interactionState = resolveInteractionConfig(interaction)
    this.emitStateChange('interaction')
  }

  updateTimeScale(timeScale?: TimeScaleConfig): void {
    this.viewportClampOptions = {
      rightOffset: timeScale?.rightOffset,
      fixLeftEdge: timeScale?.fixLeftEdge,
      fixRightEdge: timeScale?.fixRightEdge,
    }
  }

  /** Signal that data has been externally modified (e.g. bars popped). */
  markDataChanged(): void {
    this.emitStateChange('data')
  }

  executeResult(result: unknown): { ok: true; result: unknown } {
    return {
      ok: true as const,
      result,
    }
  }

  getSnapshotLite(): ChartSnapshotLite {
    return {
      timeframe: this.state.timeframe,
      compareMode: this.state.compareMode,
      chartType: this.state.chartType,
      priceScaleMode: this.state.priceScaleMode,
      viewport: { ...this.state.viewport },
      indicators: this.state.indicators.slice(),
      drawings: this.state.drawings.slice(),
      selectedDrawingId: this.state.selectedDrawingId,
      activeTool: this.state.activeTool,
      hoveredBarTs: this.state.hoveredBarTs,
      performance: this.plainPerformance,
      theme: this.themeState,
      seriesCount: this.seriesStore.getSeriesRefs().length,
    }
  }

  getSnapshot(options?: SnapshotOptions): ChartSnapshot | ChartSnapshotLite {
    const resolved: Required<SnapshotOptions> = {
      ...defaultSnapshotOptions,
      ...options,
    }

    if (!resolved.includeSeries && !resolved.includeIndicatorValues) {
      return this.getSnapshotLite()
    }

    return {
      timeframe: this.state.timeframe,
      compareMode: this.state.compareMode,
      chartType: this.state.chartType,
      priceScaleMode: this.state.priceScaleMode,
      viewport: { ...this.state.viewport },
      series: resolved.includeSeries ? this.seriesStore.getSeries() : [],
      indicators: this.state.indicators.slice(),
      indicatorResults: resolved.includeIndicatorValues
        ? Array.from(this.state.indicatorResults.values())
        : [],
      drawings: this.state.drawings.slice(),
      selectedDrawingId: this.state.selectedDrawingId,
      activeTool: this.state.activeTool,
      hoveredBarTs: this.state.hoveredBarTs,
      performance: this.plainPerformance,
      theme: this.themeState,
    }
  }
}
