import { computePriceRange } from '../../data/scales'
import { createPriceProjection } from '../../data/price-projection'
import { getVisibleBars } from '../../data/viewport-slicer'
import { fade } from '../../render/color'
import type { ChartSeriesInput, IndicatorInstance } from '../../../types'
import type { DrawApart } from '../../render/canvas2d/draw-apart'
import type { ChartHost } from '../chart-host'
import type { ChartLayers } from '../chart-layers'
import type { PaneManager } from '../pane-manager'
import type { Plot } from '../plot'

const DASHES = { solid: [], dashed: [4, 4], dotted: [2, 2] }

/** Indicators on the chart, and those with a pane of their own below it. */
export class IndicatorPainter {
  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly layers: ChartLayers,
    private readonly paneManager: PaneManager,
    private readonly drawApart: DrawApart,
  ) {}

  paintOverlays(): void {
    const ctx = this.layers.overlay
    const { width, height } = this.plot

    // Clipped to the plot: mapping bars into plot space keeps a presenter's
    // *anchors* inside the chart, but not the ink around them. A marker or a
    // centred label on one of the last bars would still paint over the axis.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()
    for (const indicator of this.host.store.getStateRef().indicators) {
      if (!indicator.visible || indicator.pane !== 'overlay') continue
      this.present(
        ctx,
        indicator,
        height,
        (series) => this.plot.projectionOf(series.id).toY,
      )
    }
    ctx.restore()
  }

  paintPanes(): void {
    const ctx = this.layers.indicators
    const { width, indicatorHeight } = this.plot.layout
    if (indicatorHeight <= 0) return

    ctx.clearRect(0, 0, width, indicatorHeight)
    const indicators = this.host.store
      .getStateRef()
      .indicators.filter((item) => item.visible && item.pane !== 'overlay')
    if (indicators.length === 0) return

    ctx.fillStyle = this.host.store.theme.background
    ctx.fillRect(0, 0, width, indicatorHeight)

    const layout = this.paneManager.getLayout()
    if (!layout?.hasUserPanes || layout.userPanes.length === 0) {
      this.paintRows(indicators, 0, indicatorHeight)
      return
    }
    layout.userPanes.forEach((pane, index) => {
      const inPane = indicators.filter(
        (item) =>
          item.paneId === pane.id ||
          item.pane === pane.id ||
          // One that names no pane goes to the first.
          (index === 0 && item.pane === 'separate' && !item.paneId),
      )
      this.paintRows(inPane, pane.top, pane.height)
    })
  }

  /** The vertical line of the crosshair, at the same moment in every pane. */
  paintCrosshair(crosshair: { x: number; visible: boolean }): void {
    const ctx = this.layers.indicatorUi
    const { width, indicatorHeight } = this.plot.layout
    ctx.clearRect(0, 0, width, indicatorHeight)

    const line = this.host.options().crosshairConfig?.vertLine
    if (!crosshair.visible || indicatorHeight <= 0 || line?.visible === false) {
      return
    }

    ctx.save()
    ctx.strokeStyle = line?.color ?? fade(this.host.store.theme.crosshair, 0.4)
    ctx.lineWidth = line?.width ?? 1
    ctx.setLineDash(DASHES[line?.style ?? 'dashed'])
    ctx.beginPath()
    ctx.moveTo(crosshair.x, 0)
    ctx.lineTo(crosshair.x, indicatorHeight)
    ctx.stroke()
    ctx.restore()
  }

  /** Indicators that share a pane share its height. */
  private paintRows(
    indicators: Array<IndicatorInstance>,
    top: number,
    height: number,
  ): void {
    const rowHeight = height / indicators.length
    indicators.forEach((indicator, index) => {
      this.paintRow(indicator, top + index * rowHeight, rowHeight)
    })
  }

  private paintRow(
    indicator: IndicatorInstance,
    top: number,
    height: number,
  ): void {
    const ctx = this.layers.indicators
    const { store } = this.host
    if (!store.getStateRef().indicatorResults.has(indicator.id)) return

    const { width } = this.plot.layout
    ctx.save()
    ctx.translate(0, top)
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()

    if (top > 0) {
      ctx.strokeStyle = store.theme.grid
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(width, 0)
      ctx.stroke()
    }

    // The line above goes all the way, the indicator ends where the price axis
    // begins, like on the chart.
    ctx.beginPath()
    ctx.rect(0, 0, this.plot.width, height)
    ctx.clip()

    this.present(ctx, indicator, height, ({ bars }) => {
      // A pane of its own has no price axis: prices fill its height.
      const range = computePriceRange(
        getVisibleBars(bars, this.plot.viewportOf(bars)),
      )
      return createPriceProjection(
        { range, mode: 'normal', basePrice: 0 },
        height,
      ).toY
    })
    ctx.restore()
  }

  /** Lets the definition of an indicator draw what was computed for it. */
  private present(
    ctx: CanvasRenderingContext2D,
    indicator: IndicatorInstance,
    height: number,
    priceToY: (series: ChartSeriesInput) => (price: number) => number,
  ): void {
    const { store } = this.host
    const { indicatorResults, compareMode } = store.getStateRef()
    const computation = indicatorResults.get(indicator.id)
    const definition = store.indicatorRegistry.get(indicator.type)
    const series = store.seriesStore.getSeriesById(indicator.seriesId, {
      clone: false,
    })
    if (!computation || !definition || !series) return

    this.drawApart(ctx, `Indicator ${indicator.type}`, () => {
      definition.presenter({
        ctx,
        // The width of the plot and not of the canvas, in the panes too: or
        // the crosshair would point at a different bar in each of them.
        width: this.plot.width,
        height,
        viewport: this.plot.viewportOf(series.bars),
        bars: series.bars,
        values: computation.values,
        indicator,
        compareMode,
        theme: store.theme,
        priceToY: priceToY(series),
      })
    })
  }
}
