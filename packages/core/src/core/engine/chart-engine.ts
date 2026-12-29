import {
  getVisibleBars,
  reanchorViewportToRight,
  visibleBarRange,
} from '../data/viewport-slicer'
import { CustomSeriesRegistry } from '../custom-series/registry'
import { CustomSeriesStore } from '../custom-series/store'
import { createDefaultDrawingRegistry } from '../drawings/registry'
import { EventLog } from '../mcp/event-log'
import { sameSeries } from '../options/diff-options'
import { sameContent } from '../options/same-content'
import { PrimitiveRegistry } from '../primitives/registry'
import { diffOptions } from '../options/diff-options'
import { computeMultiPaneLayout } from '../render/pane-layout'
import { attachContextLossHandler } from '../render/webgl/context'
import { describeCapabilities } from './chart-capabilities'
import { ChartIndicators } from './chart-indicators'
import { ChartLayers } from './chart-layers'
import { ChartStore } from './chart-store'
import { CommandBus } from './command-bus'
import { DirtyFlags } from './dirty-flags'
import { DrawingEditor } from './drawing-editor'
import { DrawingHistory } from './drawing-history'
import { DrawnParts } from './drawn-parts'
import { runEngineCommand } from './engine-commands'
import { HudSource } from './hud-source'
import { ChartInput } from './input/chart-input'
import { ChartPainter } from './paint/chart-painter'
import { PaneManager } from './pane-manager'
import { Plot } from './plot'
import { RafScheduler } from './raf-scheduler'
import { StateSource } from './state-source'
import { ToldValues } from './told-values'
import { ViewportMotion } from './viewport-motion'
import type {
  ChartBar,
  ChartCapabilities,
  ChartCommand,
  ChartCommandResult,
  ChartEvent,
  ChartSnapshot,
  ChartSnapshotLite,
  ChartStateChangeReason,
  ChartViewport,
  DrawingObject,
  DrawingPlace,
  DrawingToolType,
  ChartOptions,
  IndicatorDefinition,
  IndicatorInstanceInput,
  IndicatorType,
  PaneConfig,
  PaneId,
  PaneInput,
  QuoteLines,
  ScreenshotOptions,
  SeriesPrimitiveInput,
  SeriesReplaceUpdate,
  SnapshotOptions,
  TickUpdate,
  VisibleTimeRangeChangePayload,
} from '../../types'
import type {
  CustomSeriesBar,
  CustomSeriesInput,
} from '../../types/custom-series'
import type { Place } from '../drawings/path'
import type { ContextLossHandler } from '../render/webgl/context'
import type { ChartHost } from './chart-host'
import type { ChartEngineElements } from './chart-layers'

export type ChartEngineInput = {
  elements: ChartEngineElements
  options: ChartOptions
}

/** Looked at while drawing: a change of these is seen with the next frame. */
const LOOKED_AT: ReadonlyArray<keyof ChartOptions> = [
  'baselineConfig',
  'crosshairConfig',
  'drawingMarks',
  'histogramConfig',
  'localization',
  'priceScale',
  'timeScale',
  'watermark',
]

/**
 * One chart. It holds the parts together and is what a host talks to; what
 * happens with the pointer, where things are and how they are drawn is the
 * business of the parts.
 */
export class ChartEngine {
  private readonly elements: ChartEngineElements

  private options: ChartOptions
  /** All a component has given it the last time. */
  private synced: ChartOptions

  /** The option that is being set: its callback stays silent about that. */
  private setting: keyof ChartOptions | null = null

  private readonly told = {
    drawings: new ToldValues(),
    indicators: new ToldValues(),
    viewport: new ToldValues(),
  }

  /** The tool the host knows of. */
  private knownTool: DrawingToolType | null

  /** The window the host knows of, and what was in it. */
  private knownViewport: ChartViewport
  private knownTimeRange: VisibleTimeRangeChangePayload | null = null

  /** Where the drawing somebody works on was in the last frame. */
  private knownPlace: DrawingPlace | null = null

  /** What the host wants to see of a chart that has no bars yet. */
  private awaitedViewport: ChartViewport | null = null

  private readonly store: ChartStore

  private readonly layers: ChartLayers

  private readonly plot: Plot

  private readonly painter: ChartPainter

  private readonly motion: ViewportMotion

  private readonly drawingHistory: DrawingHistory

  readonly drawings: DrawingEditor

  private readonly input: ChartInput

  private readonly indicators: ChartIndicators

  /** What the chart shows. */
  readonly state: StateSource

  /** What is under the pointer. */
  readonly hud = new HudSource()

  private readonly commandBus: CommandBus

  private readonly scheduler: RafScheduler

  private readonly resizeObserver: ResizeObserver

  private readonly contextLossHandler: ContextLossHandler

  private readonly eventLog = new EventLog()

  private readonly eventListeners = new Set<(event: ChartEvent) => void>()

  private readonly paneManager = new PaneManager()

  private readonly drawnParts = new DrawnParts()

  private readonly drawingRegistry = createDefaultDrawingRegistry()

  private readonly primitiveRegistry = new PrimitiveRegistry()

  private readonly customSeriesRegistry = new CustomSeriesRegistry()

  private readonly customSeriesStore = new CustomSeriesStore(
    this.customSeriesRegistry,
  )

  /** What has changed since the last frame. */
  private dirtyFlags = DirtyFlags.ALL

  /** The pixel ratio the layers were sized with. None yet. */
  private sizedForDpr = 0

  /** Best bid and ask, as fast as the order book moves. Null hides them. */
  private quoteLines: QuoteLines | null = null

  constructor({ elements, options }: ChartEngineInput) {
    this.elements = elements
    this.options = options
    this.synced = options
    this.knownTool = options.activeTool ?? null

    this.store = new ChartStore(options)
    if (this.store.seriesStore.isEmpty && options.viewport) {
      this.awaitedViewport = options.viewport
    }
    this.knownViewport = this.store.getStateRef().viewport

    for (const definition of options.plugins?.drawings ?? []) {
      this.drawingRegistry.register(definition)
    }
    if (options.panes && options.panes.length > 0) {
      this.paneManager.setPanes(options.panes)
    }
    for (const primitive of options.plugins?.primitives ?? []) {
      this.primitiveRegistry.add(primitive)
    }
    for (const definition of options.plugins?.customSeries ?? []) {
      this.customSeriesRegistry.register(definition)
    }
    for (const series of options.customSeries ?? []) {
      this.customSeriesStore.add(series)
    }

    const host: ChartHost = {
      store: this.store,
      options: () => this.options,
      markDirty: (flags) => this.markDirty(flags),
    }
    this.layers = new ChartLayers(elements, this.store.performance.enableHiDpi)
    this.plot = new Plot(host)
    this.motion = new ViewportMotion(host, this.plot)
    this.drawingHistory = new DrawingHistory(this.store)
    this.drawings = new DrawingEditor(
      host,
      this.plot,
      this.drawingRegistry,
      this.drawingHistory,
    )
    this.painter = new ChartPainter({
      host,
      plot: this.plot,
      layers: this.layers,
      panes: this.paneManager,
      parts: this.drawnParts,
      drawings: this.drawings,
      primitives: this.primitiveRegistry,
      customSeries: this.customSeriesStore,
      customSeriesTypes: this.customSeriesRegistry,
    })
    this.contextLossHandler = attachContextLossHandler(
      this.layers.webgl,
      () => {
        this.painter.restore()
        this.resize()
        this.markDirty(DirtyFlags.ALL)
      },
    )

    this.indicators = new ChartIndicators(this.store)
    this.state = new StateSource(
      () => this.getSnapshot(),
      () => this.options.onSnapshot,
    )
    this.state.throttleMs = options.snapshotThrottleMs ?? 100

    this.commandBus = new CommandBus(this.store, {
      getVisibleData: (snapshot, limit) => this.getVisibleData(snapshot, limit),
      screenshot: () => this.takeScreenshot(),
      getCapabilities: () => this.getCapabilities(),
      subscribeEvents: (events) => this.eventLog.subscribe(events),
      unsubscribeEvents: (events, id) => this.eventLog.unsubscribe(events, id),
      getEvents: (id) => this.eventLog.read(id),
      undo: () => this.drawingHistory.undo(),
      redo: () => this.drawingHistory.redo(),
      resetDrawingHistory: () => this.drawingHistory.reset(),
    })

    this.scheduler = new RafScheduler({
      maxFps: this.store.performance.maxFps,
      onFrame: () => this.renderFrame(),
    })

    this.store.subscribe({
      onStateChange: (reason, onlyLastBars) =>
        this.onStateChange(reason, onlyLastBars),
      onEvent: (event) => this.onEvent(event),
      onDrawingsChange: (drawings, reason) => {
        this.drawingHistory.record(drawings)
        if (this.setting === 'drawings') return
        if (this.options.drawings) this.told.drawings.add(drawings)
        this.options.onDrawingsChange?.(drawings, reason)
      },
      onViewportChange: (viewport) => {
        this.tellOfViewport(viewport)
        this.tellOfTimeRange(viewport)
      },
    })

    this.input = new ChartInput({
      host,
      plot: this.plot,
      motion: this.motion,
      editor: this.drawings,
      history: this.drawingHistory,
      panes: this.paneManager,
      customSeries: this.customSeriesStore,
      canvas: elements.uiCanvas,
      onPanesResized: () => {
        this.resize()
        this.markDirty(DirtyFlags.ALL)
      },
    })

    this.resizeObserver = new ResizeObserver(() => {
      this.resize()
      // Sizing a canvas empties it, and this runs after the callbacks of the
      // frame. Painted here, or the chart blinks while its box is resized.
      this.renderFrame()
    })
    this.resizeObserver.observe(elements.container)

    this.resize()
    this.indicators.run()
  }

  private onEvent(event: ChartEvent): void {
    const { options } = this
    this.eventLog.write(event)
    for (const listener of this.eventListeners) listener(event)

    if (event.type === 'hudUpdate') {
      this.hud.move(event.payload)
      options.onHudUpdate?.(event.payload)
    } else if (event.type === 'contextmenu') {
      options.onContextMenu?.(event.payload)
    } else if (
      event.type === 'indicatorsChange' &&
      this.setting !== 'indicators'
    ) {
      const { indicators } = event.payload
      if (options.indicators) this.told.indicators.add(indicators)
      options.onIndicatorsChange?.(indicators)
    }
    options.onEvent?.(event)
  }

  private tellOfTool(): void {
    const { activeTool } = this.store.getStateRef()
    if (activeTool === this.knownTool) return
    this.knownTool = activeTool
    if (this.setting === 'activeTool') return
    this.options.onActiveToolChange?.(activeTool)
  }

  // ── From a change to a frame ──

  private onStateChange(
    reason: ChartStateChangeReason,
    onlyLastBars: boolean,
  ): void {
    switch (reason) {
      case 'viewport':
        this.markDirty(DirtyFlags.VIEWPORT | DirtyFlags.OVERLAY | DirtyFlags.UI)
        return
      case 'tool':
        this.drawings.followTool()
        this.tellOfTool()
        this.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
        return
      case 'selection':
        this.drawings.followSelection()
        this.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
        return
      case 'drawings':
        this.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
        return
      case 'theme':
        this.markDirty(
          DirtyFlags.OVERLAY |
            DirtyFlags.UI |
            DirtyFlags.GEOMETRY |
            DirtyFlags.INDICATORS,
        )
        // How the panes share the height is part of the theme.
        this.resize()
        return
      case 'indicators':
        this.markDirty(DirtyFlags.INDICATORS)
        return
      case 'indicator-config':
        this.markDirty(DirtyFlags.INDICATORS)
        // The panes below may have to appear, disappear or share their room.
        this.resize()
        this.indicators.schedule()
        return
      case 'data':
        this.markDirty(
          onlyLastBars
            ? DirtyFlags.LAST_BAR | DirtyFlags.UI
            : DirtyFlags.ALL,
        )
        this.hud.follow(this.plot.bars.at(-1))
        this.indicators.schedule()
        return
      case 'interaction':
        this.markDirty(DirtyFlags.UI | DirtyFlags.OVERLAY)
        return
      case 'panes':
        this.resize()
        this.markDirty(DirtyFlags.INDICATORS)
        return
    }
  }

  private markDirty(flags: number): void {
    this.dirtyFlags |= flags
    this.scheduler.requestFrame()
  }

  private renderFrame(): void {
    if (
      this.dirtyFlags === DirtyFlags.NONE ||
      this.layers.webgl.isContextLost
    ) {
      return
    }

    this.painter.paint(this.dirtyFlags, {
      crosshair: this.input.pointer.crosshair,
      quoteLines: this.quoteLines,
    })
    // Before the host hears of it: what it changes then is for the next frame.
    this.dirtyFlags = DirtyFlags.NONE
    this.tellOfDrawingPlace()
    this.state.notify()
  }

  /** For what a host puts beside the selected drawing: it goes along. */
  private tellOfDrawingPlace(): void {
    const place = this.drawings.placeInHand
    if (sameContent(place, this.knownPlace)) return
    this.knownPlace = place
    this.store.emitEvent({ type: 'drawingPlaceChange', payload: place })
  }

  /** Sizes the layers to the container and shares the height with the panes. */
  private resize(): void {
    this.input.place.forget()
    const { webgl } = this.layers
    // The window may be on another screen now, with other pixels.
    if (this.store.performance.enableHiDpi && typeof window !== 'undefined') {
      webgl.dpr = window.devicePixelRatio || 1
    }

    const { container } = this.elements
    const width = Math.max(1, Math.floor(container.clientWidth))
    const height = Math.max(1, Math.floor(container.clientHeight))
    this.paneManager.grows = this.store.theme.layout.indicatorPanes === 'grow'
    const { mainHeight, indicatorHeight, hasIndicatorPane } =
      computeMultiPaneLayout(
        height,
        this.store.getStateRef().indicators,
        this.paneManager,
      )

    // A canvas that is sized is empty until the next frame, also when the size
    // is the one it had. So nothing happens unless something did change.
    const before = this.plot.layout
    if (
      before.width === width &&
      before.height === height &&
      before.mainHeight === mainHeight &&
      before.indicatorHeight === indicatorHeight &&
      this.sizedForDpr === webgl.dpr
    ) {
      return
    }
    this.sizedForDpr = webgl.dpr
    this.plot.layout = { width, height, mainHeight, indicatorHeight }
    this.layers.resize(this.plot.layout, hasIndicatorPane)

    const size = { width, height }
    this.store.emitEvent({ type: 'sizeChange', payload: size })
    this.options.onSizeChange?.(size)

    this.markDirty(DirtyFlags.ALL)
  }

  /**
   * Bars that come in may leave the window where it is. A host that renders for
   * every word, and makes new lists each time, would be told of it for ever.
   */
  private tellOfViewport(viewport: ChartViewport): void {
    // One that was asked for past what there is comes out different.
    const isAsked = this.setting === 'viewport'
    const known = isAsked ? this.options.viewport : this.knownViewport
    this.knownViewport = viewport
    if (sameContent(viewport, known)) return
    if (this.options.viewport) this.told.viewport.add(viewport)
    this.options.onViewportChange?.(viewport)
  }

  private tellOfTimeRange(viewport: ChartViewport): void {
    const { bars } = this.plot
    const visible = visibleBarRange(viewport, bars.length)
    const payload = {
      viewport,
      from: bars[visible.start]?.ts ?? null,
      to: bars[visible.end]?.ts ?? null,
    }
    if (sameContent(payload, this.knownTimeRange)) return
    this.knownTimeRange = payload
    this.store.emitEvent({ type: 'visibleTimeRangeChange', payload })
    this.options.onVisibleTimeRangeChange?.(payload)
  }

  // ── Options ──

  /**
   * Shows what the options say, whatever the chart shows now. An option that is
   * there but undefined goes back to its default.
   */
  setOptions(patch: Partial<ChartOptions>): void {
    this.change(patch, () => false)
  }

  sync(options: ChartOptions): void {
    if (options === this.synced) return
    const patch = diffOptions(this.synced, options)
    this.synced = options
    if (patch) this.change(patch, (told, value) => told.isAnswer(value))
  }

  private change(
    patch: Partial<ChartOptions>,
    /** Whether the host only hands back what the chart has told it. */
    isAnswer: (told: ToldValues, value: unknown) => boolean,
  ): void {
    const before = this.options
    this.options = { ...before, ...patch }
    const { options, store } = this
    const given = (key: keyof ChartOptions): boolean => key in patch

    if (given('snapshotThrottleMs')) {
      this.state.throttleMs = options.snapshotThrottleMs ?? 100
    }
    if (given('theme')) store.updateTheme(options.theme)
    if (given('performance')) {
      store.updatePerformanceConfig(options.performance)
      this.scheduler.setMaxFps(store.performance.maxFps)
    }
    if (given('interaction')) store.updateInteractionConfig(options.interaction)
    if (given('drawingStyleDefaults')) {
      store.updateDrawingStyleDefaults(options.drawingStyleDefaults)
    }
    if (given('timeScale')) store.updateTimeScale(options.timeScale)
    if (given('chartType')) store.setChartType(options.chartType)
    if (given('compareMode')) store.setCompareMode(options.compareMode)
    if (given('priceScale') || given('priceScaleMode')) {
      store.setPriceScaleMode(
        options.priceScale?.mode ?? options.priceScaleMode,
      )
    }
    if (LOOKED_AT.some(given)) this.markDirty(DirtyFlags.ALL)

    // What the values of the indicators come from, all of it before they do.
    const symbol = store.seriesStore.getPrimarySeriesRef()?.id
    if (given('timeframe')) store.setTimeframe(options.timeframe)
    if (given('series')) this.showSeries(options, true)
    const { indicators = [], drawings = [] } = options
    if (given('indicators') && !isAnswer(this.told.indicators, indicators)) {
      this.set('indicators', () => store.setIndicators(indicators))
    }
    if (given('timeframe') || given('series') || given('indicators')) {
      this.indicators.run()
    }

    if (given('drawings') && !isAnswer(this.told.drawings, drawings)) {
      this.set('drawings', () => {
        if (sameContent(drawings, store.getStateRef().drawings)) return
        store.setDrawings(drawings)
      })
      // Undo must not bring back the drawings of another symbol.
      if (store.seriesStore.getPrimarySeriesRef()?.id !== symbol) {
        this.drawingHistory.reset()
      }
    }
    if (given('activeTool')) {
      this.set('activeTool', () => {
        const tool = options.activeTool ?? null
        // Setting the one it is would lose what a command said about it.
        if (store.getStateRef().activeTool !== tool) this.setActiveTool(tool)
      })
    }
    if (given('customSeries')) {
      this.showCustomSeries(before.customSeries, options.customSeries)
    }
    if (given('panes')) {
      this.paneManager.setPanes(options.panes ?? [])
      store.emitStateChange('panes')
    }
    const { viewport } = patch
    if (!viewport || !isAnswer(this.told.viewport, viewport)) {
      this.showWindow(patch, before)
    }
  }

  /** Does something for the host, whose callback need not tell it of that. */
  private set(option: keyof ChartOptions, apply: () => void): void {
    this.setting = option
    try {
      apply()
    } finally {
      this.setting = null
    }
  }

  private showWindow(
    { viewport, defaultViewport }: Partial<ChartOptions>,
    before: ChartOptions,
  ): void {
    const barsLength = this.plot.bars.length
    if (viewport) {
      if (barsLength === 0) this.awaitedViewport = viewport
      this.set('viewport', () => {
        if (sameContent(this.store.getStateRef().viewport, viewport)) return
        this.motion.stop()
        this.store.setViewport(viewport)
      })
    } else if (
      defaultViewport &&
      !sameContent(defaultViewport, before.defaultViewport)
    ) {
      this.store.setViewport(this.motion.opening(barsLength))
    }
  }

  private showCustomSeries(
    before: ChartOptions['customSeries'] = [],
    now: ChartOptions['customSeries'] = [],
  ): void {
    const known = new Map(before.map((series) => [series.id, series]))
    for (const series of now) {
      const old = known.get(series.id)
      if (!old || !sameSeries(old, series)) this.customSeriesStore.add(series)
      known.delete(series.id)
    }
    for (const id of known.keys()) this.customSeriesStore.remove(id)
    this.markDirty(DirtyFlags.ALL)
  }

  // ── Data ──

  /**
   * Show, move, or hide (null) the best bid/ask quote lines. Imperative like
   * applyTicks: quotes move as fast as an order book, too fast for an option.
   * Only the Canvas2D overlay is redrawn.
   */
  setQuoteLines(quotes: QuoteLines | null): void {
    const prev = this.quoteLines
    if (
      prev === quotes ||
      (prev !== null &&
        quotes !== null &&
        prev.bid === quotes.bid &&
        prev.ask === quotes.ask)
    ) {
      return
    }
    this.quoteLines = quotes
    this.markDirty(DirtyFlags.OVERLAY)
  }

  applyTick(update: TickUpdate): void {
    this.store.applyTick(update, { autoScroll: this.followsNewBars() })
  }

  applyTicks(updates: Array<TickUpdate>): void {
    this.store.applyTicks(updates, { autoScroll: this.followsNewBars() })
  }

  private followsNewBars(): boolean {
    return this.options.timeScale?.shiftVisibleRangeOnNewBar !== false
  }

  appendBar(update: { seriesId: string; bar: ChartBar }): void {
    this.store.appendBar(update, { autoScroll: this.followsNewBars() })
  }

  setSeries(update: SeriesReplaceUpdate): void {
    this.showSeries(update)
    this.indicators.run()
  }

  /**
   * The series of the options come back with every change of a colour or a
   * marker. Their bars are only new when the list is: else the ones that are
   * here stay, with the prices that came in since.
   */
  private showSeries({ series }: SeriesReplaceUpdate, isOption = false): void {
    const { seriesStore } = this.store
    const oldViewport = this.store.getStateRef().viewport
    const oldId = seriesStore.getPrimarySeriesRef()?.id
    const oldLength = this.plot.bars.length
    this.store.replaceSeries({ series }, isOption)

    if (seriesStore.getPrimarySeriesRef()?.id !== oldId) {
      this.plot.draggedRange = null
      this.hud.reset()
    }

    const { length } = this.plot.bars
    const rightOffset = this.options.timeScale?.rightOffset ?? 0
    const wasAtTheEnd =
      oldLength > 0 && oldViewport.endIndex >= oldLength - 1 + rightOffset

    if (oldLength === 0 && length > 0) {
      // The first bars of a chart that was opened empty.
      this.store.setViewport(this.awaitedViewport ?? this.motion.opening(length))
      this.awaitedViewport = null
    } else if (wasAtTheEnd && length > 0 && length !== oldLength) {
      // Who looks at the latest bar goes on looking at it, or as far past it.
      this.store.setViewport(
        reanchorViewportToRight(oldViewport, length, oldLength, rightOffset),
      )
    } else {
      this.store.setViewport(this.store.getStateRef().viewport, 'here')
    }
  }

  /**
   * Get all bars for a series (or primary series if no id provided).
   */
  data(seriesId?: string): Array<ChartBar> {
    if (seriesId) {
      return (
        this.store.seriesStore.getSeriesById(seriesId, { clone: true })?.bars ??
        []
      )
    }
    return this.store.seriesStore.getPrimarySeries({ clone: true })?.bars ?? []
  }

  /**
   * Get a specific bar by index.
   */
  dataByIndex(index: number, seriesId?: string): ChartBar | null {
    const series = seriesId
      ? this.store.seriesStore.getSeriesById(seriesId, { clone: false })
      : this.store.seriesStore.getPrimarySeriesRef()
    if (!series || index < 0 || index >= series.bars.length) return null
    return { ...series.bars[index] }
  }

  /**
   * Remove the last `count` bars from a series.
   */
  pop(count: number, seriesId?: string): number {
    const id = seriesId ?? this.store.seriesStore.getPrimarySeriesRef()?.id
    if (!id) return 0
    const removed = this.store.seriesStore.popBars(id, count)
    if (removed > 0) {
      this.store.markDataChanged()
    }
    return removed
  }

  /**
   * Get the current series rendering order.
   */
  seriesOrder(): Array<string> {
    return this.store.seriesStore.getSeriesOrder()
  }

  /**
   * Set the series rendering order.
   */
  setSeriesOrder(orderedIds: Array<string>): void {
    this.store.seriesStore.setSeriesOrder(orderedIds)
    this.markDirty(DirtyFlags.GEOMETRY | DirtyFlags.OVERLAY)
  }

  // ── Indicators and drawings ──

  setIndicators(indicators: Array<IndicatorInstanceInput>): void {
    this.store.setIndicators(indicators)
    this.indicators.run()
  }

  /**
   * Register an indicator definition at runtime (e.g. a `custom:*` indicator
   * backed by an external async runtime). Triggers a recompute so instances
   * whose definition arrived late pick it up.
   */
  registerIndicatorDefinition(definition: IndicatorDefinition): void {
    this.indicators.register(definition)
  }

  /**
   * Unregister an indicator definition by type. Returns false when the type
   * was not registered. Instances of the type remain but stop producing
   * values (unsupported-type error) and no longer render.
   */
  unregisterIndicatorDefinition(type: IndicatorType): boolean {
    return this.indicators.unregister(type)
  }

  setDrawings(drawings: Array<DrawingObject>): void {
    this.store.setDrawings(drawings)
  }

  setActiveTool(tool: DrawingToolType | null): void {
    this.store.setActiveTool(tool)
  }

  // ── Where things are ──

  /** Shows all bars, with a little room before the first. */
  fitContent(): void {
    const barsLength = this.plot.bars.length
    if (barsLength === 0) return
    const rightOffset = this.options.timeScale?.rightOffset ?? 0
    const room = Math.max(3, Math.round((barsLength + rightOffset) * 0.02))
    this.store.setViewport({
      startIndex: -room,
      endIndex: barsLength - 1 + rightOffset,
    })
  }

  /**
   * Scroll the viewport so that `barIndex` is centered, with optional animation.
   */
  scrollToPosition(barIndex: number, animated = false): void {
    this.motion.scrollTo(barIndex, animated)
  }

  /**
   * Convert a price value to a Y pixel coordinate. A price outside the visible
   * range is outside the plot: below 0, or past its height.
   */
  priceToCoordinate(price: number): number | null {
    return this.plot.priceToY(price)
  }

  /**
   * Convert a Y pixel coordinate to a price value.
   */
  coordinateToPrice(y: number): number | null {
    return this.plot.yToPrice(y)
  }

  /**
   * Convert a timestamp to an X pixel coordinate: the middle of the bar that
   * holds it. A time after the last bar is where that bar will be.
   */
  timeToCoordinate(ts: number): number | null {
    return this.plot.timeToX(ts)
  }

  /**
   * Convert an X pixel coordinate to a timestamp: when the bar there opens, or
   * will open where there is none yet.
   */
  coordinateToTime(x: number): number | null {
    return this.plot.xToTime(x)
  }

  /**
   * Draw everything again, now and not with the next frame. For a primitive
   * whose own data changed, or before the canvases are copied: the candles are
   * gone from theirs once they were on screen.
   */
  redraw(): void {
    this.dirtyFlags = DirtyFlags.ALL
    this.renderFrame()
  }

  /**
   * Take a screenshot with configurable options.
   */
  takeScreenshot(options?: ScreenshotOptions): { dataUrl: string } {
    const picture = this.drawnParts.whole(() => {
      this.redraw()
      return { dataUrl: this.layers.picture(this.plot.layout, options) }
    })
    // What is still being drawn goes on from where it was.
    if (this.drawnParts.isBusy) {
      this.markDirty(DirtyFlags.OVERLAY | DirtyFlags.INDICATORS)
    }
    return picture
  }

  /** Shows only the first part of something, and says where the pen is. */
  showPartDrawn(id: string, share: number): Place | null {
    this.drawnParts.set(id, share)
    this.markDirty(DirtyFlags.OVERLAY | DirtyFlags.INDICATORS)
    return this.painter.penOf(id)
  }

  // ── Commands, events, snapshots ──

  executeCommand(command: ChartCommand): ChartCommandResult {
    return runEngineCommand(this, command) ?? this.commandBus.execute(command)
  }

  subscribe(listener: (event: ChartEvent) => void): () => void {
    this.eventListeners.add(listener)
    return () => {
      this.eventListeners.delete(listener)
    }
  }

  getSnapshot(): ChartSnapshotLite
  getSnapshot(options?: SnapshotOptions): ChartSnapshot | ChartSnapshotLite
  getSnapshot(options?: SnapshotOptions): ChartSnapshot | ChartSnapshotLite {
    const snapshot = this.store.getSnapshot(options)
    snapshot.canUndo = this.drawingHistory.canUndo
    snapshot.canRedo = this.drawingHistory.canRedo
    return snapshot
  }

  getCapabilities(): ChartCapabilities {
    return describeCapabilities(
      this.drawingRegistry,
      this.store.indicatorRegistry,
    )
  }

  private getVisibleData(snapshot: ChartSnapshot, limit?: number): unknown {
    const { viewport, timeframe, series } = snapshot
    return {
      timeframe,
      viewport,
      series: series.map(({ id, bars }) => {
        const visible = getVisibleBars(bars, viewport)
        return { id, bars: limit ? visible.slice(-limit) : visible }
      }),
    }
  }

  // ── Pane Management API ──

  addPane(input?: PaneInput): PaneId {
    const paneId = this.paneManager.addPane(input)
    this.store.emitStateChange('panes')
    return paneId
  }

  removePane(paneId: PaneId): boolean {
    const removed = this.paneManager.removePane(paneId)
    if (removed) {
      // Reassign indicators that were in the removed pane back to 'separate'
      for (const indicator of this.store.getStateRef().indicators) {
        if (indicator.paneId === paneId || indicator.pane === paneId) {
          this.store.updateIndicator(indicator.id, {
            pane: 'separate',
            paneId: undefined,
          })
        }
      }
      this.store.emitStateChange('panes')
    }
    return removed
  }

  swapPanes(paneId1: PaneId, paneId2: PaneId): boolean {
    const swapped = this.paneManager.swapPanes(paneId1, paneId2)
    if (swapped) {
      this.store.emitStateChange('panes')
    }
    return swapped
  }

  updatePane(paneId: PaneId, patch: Partial<Omit<PaneConfig, 'id'>>): boolean {
    const updated = this.paneManager.updatePane(paneId, patch)
    if (updated) {
      this.store.emitStateChange('panes')
    }
    return updated
  }

  /** The panes that were added, and how the height is shared, in CSS pixels. */
  getPaneLayout() {
    const { mainHeight, indicatorHeight } = this.plot.layout
    return {
      panes: this.paneManager.getPanes(),
      layout: this.paneManager.getLayout(),
      mainHeight,
      indicatorHeight,
    }
  }

  // ── Primitive API ──

  addPrimitive(input: SeriesPrimitiveInput): string {
    const id = this.primitiveRegistry.add(input)
    this.markDirty(DirtyFlags.OVERLAY)
    return id
  }

  removePrimitive(id: string): boolean {
    const removed = this.primitiveRegistry.remove(id)
    if (removed) {
      this.markDirty(DirtyFlags.OVERLAY)
    }
    return removed
  }

  listPrimitives() {
    return this.primitiveRegistry.all().map((p) => ({
      id: p.id,
      seriesId: p.seriesId,
      zOrder: p.zOrder ?? 'afterSeries',
      visible: p.visible ?? true,
      paneId: p.paneId,
      hasPaneRenderer: !!p.paneRenderer,
      hasPriceAxisRenderer: !!p.priceAxisRenderer,
      hasTimeAxisRenderer: !!p.timeAxisRenderer,
    }))
  }

  // ── Custom Series API ──

  addCustomSeries(input: CustomSeriesInput): string {
    const id = this.customSeriesStore.add(input)
    this.markDirty(DirtyFlags.OVERLAY)
    return id
  }

  removeCustomSeries(id: string): boolean {
    const removed = this.customSeriesStore.remove(id)
    if (removed) {
      this.markDirty(DirtyFlags.OVERLAY)
    }
    return removed
  }

  updateCustomSeriesData(id: string, bars: Array<CustomSeriesBar>): boolean {
    const updated = this.customSeriesStore.updateBars(id, bars)
    if (updated) {
      this.markDirty(DirtyFlags.OVERLAY)
    }
    return updated
  }

  listCustomSeries() {
    return this.customSeriesStore.all().map((s) => ({
      id: s.id,
      type: s.type,
      label: s.label,
      color: s.color,
      visible: s.visible ?? true,
      paneId: s.paneId,
      barCount: s.bars.length,
    }))
  }

  dispose(): void {
    this.input.dispose()
    this.resizeObserver.disconnect()
    this.indicators.dispose()
    this.state.dispose()
    this.hud.dispose()
    this.motion.stop()
    this.contextLossHandler.detach()
    this.scheduler.dispose()
    this.primitiveRegistry.clear()
    this.customSeriesStore.clear()
    this.customSeriesRegistry.clear()
    this.painter.dispose()
    this.layers.dispose()
  }
}
