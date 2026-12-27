import {
  getVisibleBars,
  reanchorViewportToRight,
  visibleBarRange,
} from '../data/viewport-slicer'
import { CustomSeriesRegistry } from '../custom-series/registry'
import { CustomSeriesStore } from '../custom-series/store'
import { createDefaultDrawingRegistry } from '../drawings/registry'
import { EventLog } from '../mcp/event-log'
import { createMcpToolSchemas } from '../mcp/schema'
import { PrimitiveRegistry } from '../primitives/registry'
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
import { runEngineCommand } from './engine-commands'
import { ChartInput } from './input/chart-input'
import { ChartPainter } from './paint/chart-painter'
import { PaneManager } from './pane-manager'
import { Plot } from './plot'
import { RafScheduler } from './raf-scheduler'
import { SnapshotNotifier } from './snapshot-notifier'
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
  DrawingToolType,
  FastFinancialChartProps,
  IndicatorDefinition,
  IndicatorInstanceInput,
  IndicatorType,
  MCPToolSchema,
  PaneConfig,
  PaneId,
  PaneInput,
  ScreenshotOptions,
  SeriesPrimitiveInput,
  SeriesReplaceUpdate,
  SnapshotOptions,
  TickUpdate,
} from '../../types'
import type {
  CustomSeriesBar,
  CustomSeriesInput,
} from '../../types/custom-series'
import type { ContextLossHandler } from '../render/webgl/context'
import type { ChartHost } from './chart-host'
import type { ChartEngineElements } from './chart-layers'

type ChartEngineCallbacks = {
  onSnapshot?: (snapshot: ChartSnapshotLite) => void
  onEvent?: FastFinancialChartProps['onEvent']
  onViewportChange?: FastFinancialChartProps['onViewportChange']
  onDrawingsChange?: FastFinancialChartProps['onDrawingsChange']
}

export type ChartEngineOptions = {
  elements: ChartEngineElements
  props: FastFinancialChartProps
  callbacks?: ChartEngineCallbacks
}

const isSameDefaultViewport = (
  left?: FastFinancialChartProps['defaultViewport'],
  right?: FastFinancialChartProps['defaultViewport'],
): boolean => {
  if (left === right) {
    return true
  }

  if (!left || !right || left.type !== right.type) {
    return false
  }

  if (left.type === 'last-bars' && right.type === 'last-bars') {
    return left.bars === right.bars
  }

  if (left.type === 'indices' && right.type === 'indices') {
    return (
      left.startIndex === right.startIndex && left.endIndex === right.endIndex
    )
  }

  return false
}

/**
 * One chart. It holds the parts together and is what a host talks to; what
 * happens with the pointer, where things are and how they are drawn is the
 * business of the parts.
 */
export class ChartEngine {
  private readonly elements: ChartEngineElements

  private readonly callbacks?: ChartEngineCallbacks

  private latestProps: FastFinancialChartProps

  private readonly store: ChartStore

  private readonly layers: ChartLayers

  private readonly plot: Plot

  private readonly painter: ChartPainter

  private readonly motion: ViewportMotion

  private readonly drawingHistory: DrawingHistory

  private readonly drawingEditor: DrawingEditor

  private readonly input: ChartInput

  private readonly indicators: ChartIndicators

  private readonly snapshots: SnapshotNotifier

  private readonly commandBus: CommandBus

  private readonly scheduler: RafScheduler

  private readonly resizeObserver: ResizeObserver

  private readonly contextLossHandler: ContextLossHandler

  private readonly mcpSchema = createMcpToolSchemas()

  private readonly eventLog = new EventLog()

  private readonly eventListeners = new Set<(event: ChartEvent) => void>()

  private readonly paneManager = new PaneManager()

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
  private quoteLines: { bid: number; ask: number } | null = null

  constructor(options: ChartEngineOptions) {
    const { elements, props, callbacks } = options
    this.elements = elements
    this.callbacks = callbacks
    this.latestProps = props

    this.store = new ChartStore({
      props: {
        series: props.series,
        timeframe: props.timeframe,
        chartType: props.chartType,
        compareMode: props.compareMode,
        priceScaleMode: props.priceScale?.mode ?? props.priceScaleMode,
        indicators: props.indicators,
        drawings: props.drawings,
        activeTool: props.activeTool,
        defaultViewport: props.defaultViewport,
        viewport: props.viewport,
        theme: props.theme,
        performance: props.performance,
        interaction: props.interaction,
        plugins: props.plugins,
        timeScale: props.timeScale,
      },
    })
    this.store.updateDrawingStyleDefaults(props.drawingStyleDefaults)

    for (const definition of props.plugins?.drawings ?? []) {
      this.drawingRegistry.register(definition)
    }
    if (props.panes && props.panes.length > 0) {
      this.paneManager.setPanes(props.panes)
    }
    for (const primitive of props.plugins?.primitives ?? []) {
      this.primitiveRegistry.add(primitive)
    }
    for (const definition of props.plugins?.customSeries ?? []) {
      this.customSeriesRegistry.register(definition)
    }
    for (const series of props.customSeries ?? []) {
      this.customSeriesStore.add(series)
    }

    const host: ChartHost = {
      store: this.store,
      props: () => this.latestProps,
      markDirty: (flags) => this.markDirty(flags),
    }
    this.layers = new ChartLayers(elements, this.store.performance.enableHiDpi)
    this.plot = new Plot(host)
    this.motion = new ViewportMotion(host, this.plot)
    this.drawingHistory = new DrawingHistory(this.store)
    this.drawingEditor = new DrawingEditor(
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
      drawingTypes: this.drawingRegistry,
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
    this.snapshots = new SnapshotNotifier(
      () => this.store.getSnapshotLite(),
      () => [this.callbacks?.onSnapshot, this.latestProps.onSnapshot],
    )
    this.snapshots.throttleMs = props.snapshotThrottleMs ?? 100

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
      onEvent: (event) => {
        this.eventLog.write(event)
        for (const listener of this.eventListeners) listener(event)
        this.callbacks?.onEvent?.(event)
      },
      onDrawingsChange: (drawings, reason) => {
        this.drawingHistory.record(drawings)
        this.callbacks?.onDrawingsChange?.(drawings, reason)
      },
      onViewportChange: (viewport) => {
        this.callbacks?.onViewportChange?.(viewport)
        this.emitVisibleTimeRangeChange(viewport)
      },
    })

    this.input = new ChartInput({
      host,
      plot: this.plot,
      motion: this.motion,
      editor: this.drawingEditor,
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

  // ── From a change to a frame ──

  private onStateChange(
    reason: ChartStateChangeReason,
    onlyLastBars: boolean,
  ): void {
    switch (reason) {
      case 'viewport':
        this.markDirty(DirtyFlags.VIEWPORT | DirtyFlags.OVERLAY | DirtyFlags.UI)
        return
      case 'drawings':
      case 'selection':
      case 'tool':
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

    const { crosshair, hoveredDrawingId } = this.input.pointer
    this.painter.paint(this.dirtyFlags, {
      crosshair,
      hoveredDrawing: this.drawingEditor.find(hoveredDrawingId),
      quoteLines: this.quoteLines,
    })
    // Before the host hears of it: what it changes then is for the next frame.
    this.dirtyFlags = DirtyFlags.NONE
    this.snapshots.notify()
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
    this.latestProps.onSizeChange?.(size)

    this.markDirty(DirtyFlags.ALL)
  }

  private emitVisibleTimeRangeChange(viewport: ChartViewport): void {
    const { bars } = this.plot
    const visible = visibleBarRange(viewport, bars.length)
    const payload = {
      viewport,
      from: bars[visible.start]?.ts ?? null,
      to: bars[visible.end]?.ts ?? null,
    }
    this.store.emitEvent({ type: 'visibleTimeRangeChange', payload })
    this.latestProps.onVisibleTimeRangeChange?.(payload)
  }

  // ── Props ──

  updateProps(nextProps: Partial<FastFinancialChartProps>): void {
    const previousProps = this.latestProps
    this.latestProps = {
      ...this.latestProps,
      ...nextProps,
    }
    const { controlled } = this.latestProps
    this.snapshots.throttleMs = this.latestProps.snapshotThrottleMs ?? 100

    if (nextProps.theme && nextProps.theme !== previousProps.theme) {
      this.store.updateTheme(this.latestProps.theme)
    }

    if (
      nextProps.performance &&
      nextProps.performance !== previousProps.performance
    ) {
      this.store.updatePerformanceConfig(this.latestProps.performance)
      this.scheduler.setMaxFps(this.store.performance.maxFps)
    }

    if (
      nextProps.interaction &&
      nextProps.interaction !== previousProps.interaction
    ) {
      this.store.updateInteractionConfig(this.latestProps.interaction)
    }

    if (nextProps.drawingStyleDefaults !== previousProps.drawingStyleDefaults) {
      this.store.updateDrawingStyleDefaults(nextProps.drawingStyleDefaults)
    }

    if (nextProps.series && nextProps.series !== previousProps.series) {
      this.setSeries({ series: nextProps.series })
    }

    if (
      nextProps.timeframe &&
      nextProps.timeframe !== previousProps.timeframe
    ) {
      this.store.setTimeframe(nextProps.timeframe)
    }

    if (
      controlled?.indicators &&
      nextProps.indicators &&
      nextProps.indicators !== previousProps.indicators
    ) {
      this.store.setIndicators(nextProps.indicators)
      this.indicators.run()
    }

    if (
      controlled?.drawings &&
      nextProps.drawings &&
      nextProps.drawings !== previousProps.drawings
    ) {
      this.store.setDrawings(nextProps.drawings)
    }

    if (
      nextProps.activeTool !== undefined &&
      nextProps.activeTool !== previousProps.activeTool
    ) {
      // Remove measure drawing when switching away from measure tool
      if (
        previousProps.activeTool === 'measure' &&
        nextProps.activeTool !== 'measure'
      ) {
        this.drawingEditor.removeMeasurement()
      }
      // Reconcile against the store, not just the previous props: hosts that
      // activate tools through the setActiveTool command (which carries meta,
      // e.g. path presets) update the store before this prop echo arrives —
      // re-setting the same tool here would wipe that activeToolMeta.
      if (this.store.getStateRef().activeTool !== nextProps.activeTool) {
        this.store.setActiveTool(nextProps.activeTool)
      }
    }

    if (
      nextProps.chartType &&
      nextProps.chartType !== previousProps.chartType
    ) {
      this.store.setChartType(nextProps.chartType)
      this.markDirty(DirtyFlags.GEOMETRY)
    }

    if (
      nextProps.compareMode &&
      nextProps.compareMode !== previousProps.compareMode
    ) {
      this.store.setCompareMode(nextProps.compareMode)
    }

    if (
      nextProps.priceScaleMode &&
      nextProps.priceScaleMode !== previousProps.priceScaleMode
    ) {
      this.store.setPriceScaleMode(nextProps.priceScaleMode)
    }

    // priceScale.mode overrides top-level priceScaleMode
    if (
      nextProps.priceScale?.mode &&
      nextProps.priceScale.mode !== previousProps.priceScale?.mode
    ) {
      this.store.setPriceScaleMode(nextProps.priceScale.mode)
    }

    // If priceScale config changes, mark geometry dirty for margins/inversion
    if (
      nextProps.priceScale &&
      nextProps.priceScale !== previousProps.priceScale
    ) {
      this.markDirty(DirtyFlags.GEOMETRY | DirtyFlags.OVERLAY | DirtyFlags.UI)
    }

    // If timeScale config changes, update viewport clamp options
    if (
      nextProps.timeScale &&
      nextProps.timeScale !== previousProps.timeScale
    ) {
      const { rightOffset, fixLeftEdge, fixRightEdge } = nextProps.timeScale
      this.store.updateViewportClampOptions({
        rightOffset,
        fixLeftEdge,
        fixRightEdge,
      })
      this.markDirty(DirtyFlags.GEOMETRY | DirtyFlags.OVERLAY | DirtyFlags.UI)
    }

    if (
      controlled?.viewport &&
      nextProps.viewport &&
      nextProps.viewport !== previousProps.viewport
    ) {
      this.store.setViewport(nextProps.viewport)
    }

    if (
      !controlled?.viewport &&
      nextProps.defaultViewport &&
      !isSameDefaultViewport(
        nextProps.defaultViewport,
        previousProps.defaultViewport,
      ) &&
      !nextProps.viewport
    ) {
      this.store.setViewport(this.motion.opening(this.plot.bars.length))
    }

    // Sync pane configurations from props
    if (nextProps.panes && nextProps.panes !== previousProps.panes) {
      this.paneManager.setPanes(nextProps.panes)
      this.store.emitStateChange('panes')
    }
  }

  // ── Data ──

  /**
   * Show, move, or hide (null) the best bid/ask quote lines. Imperative like
   * applyTicks — quotes tick at orderbook cadence and must not flow through
   * React props. Only the Canvas2D overlay is redrawn.
   */
  setQuoteLines(quotes: { bid: number; ask: number } | null): void {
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
    const { timeScale, controlled } = this.latestProps
    return timeScale?.shiftVisibleRangeOnNewBar !== false && !controlled?.viewport
  }

  appendBar(update: { seriesId: string; bar: ChartBar }): void {
    this.store.appendBar(update, { autoScroll: this.followsNewBars() })
  }

  setSeries(update: SeriesReplaceUpdate): void {
    const oldViewport = this.store.getStateRef().viewport
    const oldId = this.store.seriesStore.getPrimarySeriesRef()?.id
    const oldLength = this.plot.bars.length
    if (!this.store.replaceSeries(update)) return

    const newId = this.store.seriesStore.getPrimarySeriesRef()?.id
    if (oldId !== undefined && oldId !== newId) this.plot.draggedRange = null

    if (!this.latestProps.controlled?.viewport) {
      const { length } = this.plot.bars
      const rightOffset = this.latestProps.timeScale?.rightOffset ?? 0
      const wasAtTheEnd =
        oldLength > 0 && oldViewport.endIndex >= oldLength - 1 + rightOffset

      if (oldLength === 0 && length > 0) {
        // The first bars of a chart that was opened empty.
        this.store.setViewport(this.motion.opening(length))
      } else if (wasAtTheEnd && length > 0 && length !== oldLength) {
        // Who looks at the latest bar goes on looking at it, or as far past it.
        this.store.setViewport(
          reanchorViewportToRight(oldViewport, length, oldLength, rightOffset),
        )
      } else {
        this.store.setViewport(this.store.getStateRef().viewport, 'here')
      }
    }
    this.indicators.run()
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
    const { activeTool } = this.store.getStateRef()
    if (activeTool === 'measure' && tool !== 'measure') {
      this.drawingEditor.removeMeasurement()
    }
    this.store.setActiveTool(tool)
  }

  // ── Where things are ──

  /** Shows all bars, with a little room before the first. */
  fitContent(): void {
    const barsLength = this.plot.bars.length
    if (barsLength === 0) return
    const rightOffset = this.latestProps.timeScale?.rightOffset ?? 0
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
    this.redraw()
    return { dataUrl: this.layers.picture(this.plot.layout, options) }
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

  getSnapshot(options?: SnapshotOptions): ChartSnapshot | ChartSnapshotLite {
    const snapshot = this.store.getSnapshot(options)
    snapshot.canUndo = this.drawingHistory.canUndo
    snapshot.canRedo = this.drawingHistory.canRedo
    return snapshot
  }

  getMcpSchema(): Array<MCPToolSchema> {
    return this.mcpSchema.slice()
  }

  getCapabilities(): ChartCapabilities {
    return describeCapabilities(
      this.drawingRegistry,
      this.store.indicatorRegistry,
      this.mcpSchema,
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
    this.snapshots.dispose()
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
