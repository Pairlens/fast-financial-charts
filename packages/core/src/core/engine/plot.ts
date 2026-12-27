import { viewportInSeries } from '../data/compare-series'
import { createPriceProjection } from '../data/price-projection'
import { timeAtSlot } from '../data/time-axis'
import { slotAtRatio } from '../data/viewport-slicer'
import { toXFromTs } from '../drawings/transforms'
import { DirtyFlags } from './dirty-flags'
import { zoomPriceRange } from './zoom-math'
import type {
  ChartBar,
  ChartViewport,
  MouseEventParams,
  NumericRange,
} from '../../types'
import type { PriceFrame, PriceProjection } from '../data/price-projection'
import type { DrawingTransformContext } from '../drawings/transforms'
import type { ChartHost } from './chart-host'

/** In CSS pixels. */
export type ChartLayout = {
  width: number
  height: number
  /** The chart with its axes, without the panes below it. */
  mainHeight: number
  indicatorHeight: number
}

/**
 * Where things are: from pixels to bars and prices, and back.
 *
 * Everything that is drawn, hit, dragged or asked for goes through here, so a
 * price has one place on the chart and not one per part of the code.
 */
export class Plot {
  layout: ChartLayout = {
    width: 1,
    height: 1,
    mainHeight: 1,
    indicatorHeight: 0,
  }

  /** What the last frame drew the prices against, and where that puts a price. */
  projection: PriceProjection = createPriceProjection(
    { range: { min: 0, max: 1 }, mode: 'normal', basePrice: 0 },
    1,
  )

  /** The range somebody dragged the price axis to, in the units of the scale. */
  draggedRange: NumericRange | null = null

  /** The kind of scale {@link draggedRange} was made on. */
  private scaleKind = ''

  /** The projection of every compared series, by id. Empty with one series. */
  private readonly seriesProjections = new Map<string, PriceProjection>()

  constructor(private readonly host: ChartHost) {}

  get priceAxisWidth(): number {
    const { priceScale } = this.host.options()
    if (priceScale?.visible === false) return 0
    return Math.max(
      priceScale?.minimumWidth ?? 0,
      this.host.store.theme.layout.priceAxisWidth,
    )
  }

  /**
   * Width of the plot area: the container minus the price-axis gutter.
   *
   * Every bar-index ↔ x mapping must go through this: the GL viewport, the
   * indicator presenters, drawings, and all pointer math. Mapping a bar across
   * the full container width instead pushes the newest bars underneath the
   * opaque price-axis panel, where they are unreachable without scrolling, and
   * puts the series in a different coordinate space than the grid, the axis
   * labels, and the crosshair.
   */
  get width(): number {
    return Math.max(1, this.layout.width - this.priceAxisWidth)
  }

  /**
   * Height of the plot area: the main pane minus the time-axis gutter. The
   * price ↔ y counterpart of {@link width}.
   */
  get height(): number {
    return Math.max(
      1,
      this.layout.mainHeight - this.host.store.theme.layout.timeAxisHeight,
    )
  }

  /** On the chart, its axes and the panes below it. */
  contains(x: number, y: number): boolean {
    return (
      x >= 0 && y >= 0 && x <= this.layout.width && y <= this.layout.height
    )
  }

  isOnPriceAxis(x: number): boolean {
    const { priceAxisWidth } = this
    return priceAxisWidth > 0 && x >= this.layout.width - priceAxisWidth
  }

  isOnTimeAxis(x: number, y: number): boolean {
    return x < this.width && y >= this.height && y < this.layout.mainHeight
  }

  // ── Time ──

  /** The bars that count the time axis, those of the first series. */
  get bars(): Array<ChartBar> {
    return this.host.store.seriesStore.getPrimarySeriesRef()?.bars ?? []
  }

  /** The window on screen, counted in the bars of one series. */
  viewportOf(bars: Array<ChartBar>): ChartViewport {
    const { seriesStore } = this.host.store
    return viewportInSeries(
      this.host.store.getStateRef().viewport,
      seriesStore.getPrimarySeriesRef()?.bars ?? bars,
      bars,
    )
  }

  /** How far from the left edge an x is, from 0 to 1. */
  ratioAt(x: number): number {
    return Math.max(0, Math.min(1, x / this.width))
  }

  /** The slot of the time axis at an x, also where there is no bar yet. */
  slotAt(x: number): number {
    const { viewport } = this.host.store.getStateRef()
    return Math.max(0, slotAtRatio(viewport, x / this.width))
  }

  /** The bar at an x. After the last one it is the last one. */
  barAt(x: number): ChartBar | null {
    const { bars } = this
    if (bars.length === 0) return null
    return bars[Math.min(this.slotAt(x), bars.length - 1)]
  }

  timeToX(ts: number): number | null {
    return this.bars.length > 0 ? toXFromTs(ts, this.drawingTransform()) : null
  }

  xToTime(x: number): number | null {
    const { bars } = this
    return bars.length > 0 ? timeAtSlot(bars, this.slotAt(x)) : null
  }

  // ── Prices ──

  /** Takes over what the price pass drew against. */
  setFrames(frame: PriceFrame, seriesFrames?: Map<string, PriceFrame>): void {
    const { height } = this
    this.projection = createPriceProjection(frame, height)
    this.seriesProjections.clear()
    seriesFrames?.forEach((seriesFrame, id) => {
      this.seriesProjections.set(id, createPriceProjection(seriesFrame, height))
    })
  }

  /** The projection of one series: its own when several are compared. */
  projectionOf(seriesId: string): PriceProjection {
    return this.seriesProjections.get(seriesId) ?? this.projection
  }

  priceToY(price: number): number | null {
    return this.hasSize() ? this.projection.toY(price) : null
  }

  yToPrice(y: number): number | null {
    return this.hasSize() ? this.projection.toPrice(y) : null
  }

  /** Stretches a range by a factor. The price at `anchor`, 0 to 1, stays. */
  zoomPrices(range: NumericRange, factor: number, anchor: number): void {
    this.draggedRange = zoomPriceRange(
      range,
      factor,
      anchor,
      this.projection.mode,
    )
    this.host.markDirty(
      DirtyFlags.VIEWPORT | DirtyFlags.OVERLAY | DirtyFlags.UI,
    )
  }

  fitPrices(): void {
    this.draggedRange = null
    this.host.markDirty(
      DirtyFlags.VIEWPORT | DirtyFlags.OVERLAY | DirtyFlags.UI,
    )
  }

  /**
   * A range somebody dragged the axis to counts in the units of its scale.
   * After a change from prices to percent, or to an inverted axis, it would
   * show nothing that makes sense, so the axis fits itself again.
   */
  forgetRangeOfOtherScale(): void {
    const { store } = this.host
    const state = store.getStateRef()
    const compared =
      store.seriesStore
        .getSeriesRefs()
        .filter((item) => item.visible !== false).length > 1
    const kind = [
      state.priceScaleMode,
      compared && state.compareMode,
      this.host.options().priceScale?.inverted === true,
    ].join()
    if (this.scaleKind !== kind) {
      if (this.scaleKind !== '') this.draggedRange = null
      this.scaleKind = kind
    }
  }

  // ── Both ──

  drawingTransform(): DrawingTransformContext {
    return {
      bars: this.bars,
      viewport: this.host.store.getStateRef().viewport,
      width: this.width,
      projection: this.projection,
    }
  }

  /** What `onClick` and its like are told about a place. */
  describe(x: number, y: number): MouseEventParams {
    const bar = this.barAt(x)
    return {
      time: bar?.ts ?? null,
      point: { x, y },
      price: bar?.close ?? null,
      seriesData: bar,
    }
  }

  /** Whether there is a plot to convert to: a chart without a size has none. */
  private hasSize(): boolean {
    return (
      this.layout.mainHeight > this.host.store.theme.layout.timeAxisHeight
    )
  }
}
