import { isPriceTransformChartType } from '../../data/price-transforms'
import { renderBaselinePass } from '../../render/canvas2d/baseline-pass'
import { createDrawApart } from '../../render/canvas2d/draw-apart'
import { renderGridPass } from '../../render/canvas2d/grid-pass'
import { renderMarkersPass } from '../../render/canvas2d/markers-pass'
import { renderTextOverlayPass } from '../../render/canvas2d/text-overlay-pass'
import {
  computeTimeAxisTicks,
  createTextMeasurer,
  timeAxisFont,
} from '../../render/canvas2d/time-ticks'
import { renderUiOverlayPass } from '../../render/canvas2d/ui-overlay-pass'
import { clearWebGL } from '../../render/webgl/context'
import {
  createPricePassState,
  renderPricePass,
} from '../../render/webgl/passes/price-pass'
import { renderVolumePass } from '../../render/webgl/passes/volume-pass'
import { AreaProgram } from '../../render/webgl/programs/area-program'
import { BarProgram } from '../../render/webgl/programs/bar-program'
import { CandleProgram } from '../../render/webgl/programs/candle-program'
import { LineProgram } from '../../render/webgl/programs/line-program'
import { ThickLineProgram } from '../../render/webgl/programs/thick-line-program'
import { DirtyFlags, hasDirtyFlag } from '../dirty-flags'
import { DrawingPainter } from './drawing-painter'
import { GuestPainter } from './guest-painter'
import { IndicatorPainter } from './indicator-painter'
import type { ChartSeriesInput } from '../../../types'
import type { CustomSeriesRegistry } from '../../custom-series/registry'
import type { CustomSeriesStore } from '../../custom-series/store'
import type { PrimitiveRegistry } from '../../primitives/registry'
import type { TimeAxisTick } from '../../render/canvas2d/time-ticks'
import type { ChartHost } from '../chart-host'
import type { ChartLayers } from '../chart-layers'
import type { DirtyFlag } from '../dirty-flags'
import type { DrawingEditor } from '../drawing-editor'
import type { Place } from '../../drawings/path'
import type { DrawnParts } from '../drawn-parts'
import type { PaneManager } from '../pane-manager'
import type { Plot } from '../plot'

export type ChartPainterParts = {
  host: ChartHost
  plot: Plot
  layers: ChartLayers
  panes: PaneManager
  parts: DrawnParts
  drawings: DrawingEditor
  primitives: PrimitiveRegistry
  customSeries: CustomSeriesStore
  customSeriesTypes: CustomSeriesRegistry
}

/** What is on the chart and not in its store. */
export type LiveParts = {
  crosshair: { x: number; y: number; visible: boolean }
  /** Best bid and ask. Null hides them. */
  quoteLines: { bid: number; ask: number } | null
}

const createPrograms = (gl: WebGL2RenderingContext) => ({
  candleProgram: new CandleProgram(gl),
  barProgram: new BarProgram(gl),
  lineProgram: new LineProgram(gl),
  areaProgram: new AreaProgram(gl),
  thickLineProgram: new ThickLineProgram(gl),
})

/**
 * Draws a frame, each layer only for what it shows. A canvas that nobody
 * touches costs nothing, one that is painted has to go to the screen whole.
 */
export class ChartPainter {
  private readonly programs: ReturnType<typeof createPrograms>

  /** What this chart has on the graphics card. */
  private readonly pricePassState = createPricePassState()

  private readonly drawApart = createDrawApart()

  private readonly indicators: IndicatorPainter

  private readonly guests: GuestPainter

  private readonly drawings: DrawingPainter

  /**
   * The grid lines and the labels of the time axis come from one plan, so they
   * stand at the same bars.
   */
  private timeTicks: Array<TimeAxisTick> = []

  /** The layer below the candles was drawn with primitives on it. */
  private arePrimitivesOnGrid = false

  /** Whether the canvas of the crosshair has anything on it. */
  private isCrosshairDrawn = false

  constructor(private readonly parts: ChartPainterParts) {
    const { host, plot, layers, panes } = parts
    this.programs = createPrograms(layers.webgl.gl)
    this.indicators = new IndicatorPainter(
      host,
      plot,
      layers,
      panes,
      parts.parts,
      this.drawApart,
    )
    this.guests = new GuestPainter(
      host,
      plot,
      layers,
      parts.primitives,
      parts.customSeries,
      parts.customSeriesTypes,
      this.drawApart,
    )
    this.drawings = new DrawingPainter(
      host,
      plot,
      parts.drawings.scene,
      parts.parts,
      this.drawApart,
      layers.overlay,
    )
  }

  /** The graphics card forgot everything. */
  restore(): void {
    for (const program of Object.values(this.programs)) {
      program.recreate(this.parts.layers.webgl.gl)
    }
  }

  /** Where the pen is that draws a drawing or an indicator bit by bit. */
  penOf(id: string): Place | null {
    return this.drawings.penOf(id) ?? this.indicators.penOf(id)
  }

  dispose(): void {
    for (const program of Object.values(this.programs)) program.dispose()
  }

  paint(flags: DirtyFlag, live: LiveParts): void {
    const { host, layers, plot } = this.parts
    const primary = host.store.seriesStore.getPrimarySeriesRef()
    if (!primary) {
      layers.clear(plot.layout)
      return
    }

    const moved = hasDirtyFlag(flags, DirtyFlags.GEOMETRY | DirtyFlags.VIEWPORT)
    const ticked = hasDirtyFlag(flags, DirtyFlags.LAST_BAR)
    // It has the last price on it, so it goes along with every tick.
    const overlaid =
      moved ||
      ticked ||
      hasDirtyFlag(flags, DirtyFlags.OVERLAY | DirtyFlags.INDICATORS)

    // A tick cannot move the time axis.
    if (moved) this.planTimeAxis()
    if (moved || ticked) this.paintSeries(primary, flags)

    if (overlaid) this.drawings.prepare(this.parts.drawings.inHand)

    // On its own a grid moves with the view only; what primitives draw there
    // can change whenever the overlay does.
    const { hasPrimitivesBehind } = this.guests
    const areDrawingsStale = overlaid && this.drawings.isGroundStale(ticked)
    if (
      moved ||
      areDrawingsStale ||
      (overlaid && (hasPrimitivesBehind || this.arePrimitivesOnGrid))
    ) {
      this.paintGround()
      this.arePrimitivesOnGrid = hasPrimitivesBehind
    }
    if (overlaid) this.paintOverlay(primary, live.quoteLines)

    // A tick reaches the panes with the values it is computed into, shortly.
    if (moved || hasDirtyFlag(flags, DirtyFlags.INDICATORS)) {
      this.indicators.paintPanes()
    }
    if (
      (moved || hasDirtyFlag(flags, DirtyFlags.UI)) &&
      (live.crosshair.visible || this.isCrosshairDrawn)
    ) {
      this.paintCrosshair(primary, live)
    }
  }

  private planTimeAxis(): void {
    const { host, plot, layers } = this.parts
    const { timeScale, localization } = host.options()
    this.timeTicks = computeTimeAxisTicks({
      bars: plot.bars,
      viewport: host.store.getStateRef().viewport,
      chartWidth: plot.width,
      measureText: createTextMeasurer(
        layers.overlay,
        timeAxisFont(host.store.theme),
      ),
      tickMarkFormatter: timeScale?.tickMarkFormatter,
      locale: localization?.locale,
    })
  }

  /** Candles and volume, on the graphics card. */
  private paintSeries(primary: ChartSeriesInput, flags: DirtyFlag): void {
    const { host, plot, layers } = this.parts
    const { webgl } = layers
    const { store } = host
    const state = store.getStateRef()
    const { priceScale, histogramConfig } = host.options()

    // To transparent, so the grid shows through.
    clearWebGL(webgl, [0, 0, 0, 0])

    // The plot and not the whole canvas, like everything on the other layers.
    // Over the whole canvas the newest bars would hide below the price axis.
    const { timeAxisHeight } = store.theme.layout
    const pixelWidth = Math.max(1, Math.floor(plot.width * webgl.dpr))
    const pixelHeight = Math.max(
      1,
      Math.floor((plot.layout.mainHeight - timeAxisHeight) * webgl.dpr),
    )
    webgl.gl.viewport(
      0,
      Math.floor(timeAxisHeight * webgl.dpr),
      pixelWidth,
      pixelHeight,
    )

    plot.forgetRangeOfOtherScale()
    const { frame, seriesFrames } = renderPricePass({
      ...this.programs,
      series: store.seriesStore.getSeriesRefs(),
      viewport: state.viewport,
      compareMode: state.compareMode,
      chartType: state.chartType,
      priceScaleMode: state.priceScaleMode,
      theme: store.theme,
      yRangeOverride: plot.draggedRange,
      scaleMargins: priceScale?.scaleMargins,
      inverted: priceScale?.inverted,
      histogramBaseValue: histogramConfig?.baseValue,
      changed: hasDirtyFlag(flags, DirtyFlags.GEOMETRY)
        ? 'bars'
        : hasDirtyFlag(flags, DirtyFlags.LAST_BAR)
          ? 'last bar'
          : 'view',
      canvasPixelWidth: pixelWidth,
      canvasPixelHeight: pixelHeight,
      dpr: webgl.dpr,
      state: this.pricePassState,
    })
    plot.setFrames(frame, seriesFrames)

    // Bricks are not bars: a volume per bar would stand in the wrong places.
    if (!isPriceTransformChartType(state.chartType)) {
      renderVolumePass({
        bars: primary.bars,
        viewport: state.viewport,
        theme: store.theme,
        lineProgram: this.programs.lineProgram,
      })
    }
  }

  /** Background, grid, and what lies behind the candles. */
  private paintGround(): void {
    const { host, plot, layers } = this.parts
    renderGridPass({
      ctx: layers.grid,
      width: plot.layout.width,
      height: plot.layout.mainHeight,
      theme: host.store.theme,
      priceAxisWidth: plot.priceAxisWidth,
      timeTicks: this.timeTicks,
      behindLines: () => this.guests.paintPrimitives(layers.grid, 'behindGrid'),
    })
    this.guests.paintPrimitives(layers.grid, 'behindSeries')
    this.drawings.paintGround(layers.grid)
  }

  /** Everything over the candles but the crosshair. */
  private paintOverlay(
    primary: ChartSeriesInput,
    quoteLines: LiveParts['quoteLines'],
  ): void {
    const { host, plot, layers } = this.parts
    const { theme } = host.store
    const state = host.store.getStateRef()
    const { priceScale, timeScale, watermark, localization, baselineConfig } =
      host.options()
    const { width, mainHeight } = plot.layout
    const { bars, markers } = primary
    const { priceAxisWidth } = plot
    const ctx = layers.overlay
    const shared = {
      ctx,
      bars,
      viewport: state.viewport,
      projection: plot.projection,
    }

    ctx.clearRect(0, 0, width, mainHeight)

    const lastBar = bars.at(-1) ?? null
    renderTextOverlayPass({
      ...shared,
      width,
      height: mainHeight,
      theme,
      lastClose: lastBar?.close ?? null,
      lastBar,
      pricePrecision: primary.pricePrecision,
      priceScale,
      tickMarkFormatter: timeScale?.tickMarkFormatter,
      priceLines: primary.priceLines,
      quoteLines,
      watermark,
      priceFormatter: localization?.priceFormatter,
      locale: localization?.locale,
      timeTicks: this.timeTicks,
      marks: this.drawings.marks(),
    })

    // The axes are on this layer, for the primitives behind the candles too.
    this.guests.paintPrimitiveAxes('behindGrid')
    this.guests.paintPrimitiveAxes('behindSeries')

    if (state.chartType === 'baseline') {
      renderBaselinePass({
        ...shared,
        width,
        baseline: baselineConfig,
        priceAxisWidth,
      })
    }

    this.indicators.paintOverlays()
    this.guests.paintCustomSeries()
    this.paintPrimitivesAbove('afterSeries')

    if (markers && markers.length > 0) {
      renderMarkersPass({ ...shared, width, theme, markers, priceAxisWidth })
    }

    this.drawings.paint(ctx, this.parts.drawings.inHand)

    this.paintPrimitivesAbove('topmost')
  }

  private paintPrimitivesAbove(zOrder: 'afterSeries' | 'topmost'): void {
    this.guests.paintPrimitives(this.parts.layers.overlay, zOrder)
    this.guests.paintPrimitiveAxes(zOrder)
  }

  private paintCrosshair(
    primary: ChartSeriesInput,
    { crosshair }: LiveParts,
  ): void {
    const { host, plot, layers } = this.parts
    const { theme } = host.store
    const { crosshairConfig, timeScale, localization } = host.options()
    renderUiOverlayPass({
      ctx: layers.ui,
      width: plot.layout.width,
      height: plot.layout.mainHeight,
      bars: primary.bars,
      viewport: host.store.getStateRef().viewport,
      projection: plot.projection,
      pricePrecision: primary.pricePrecision,
      theme,
      crosshair,
      caught: this.parts.drawings.maker.caught,
      crosshairConfig,
      priceFormatter: localization?.priceFormatter,
      seriesColor: primary.color,
      timeAxisHeight: theme.layout.timeAxisHeight,
      priceAxisWidth: plot.priceAxisWidth,
      tickMarkFormatter: timeScale?.tickMarkFormatter,
      timeFormatter: localization?.timeFormatter,
    })
    this.indicators.paintCrosshair(crosshair)
    this.isCrosshairDrawn = crosshair.visible
  }
}
