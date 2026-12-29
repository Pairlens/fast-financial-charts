import { computePriceRange } from '../../data/scales'
import { createPriceProjection } from '../../data/price-projection'
import { getVisibleBars } from '../../data/viewport-slicer'
import { forEachOnScreen } from '../../indicators/presenters/on-screen'
import { fade } from '../../render/color'
import type {
  ChartSeriesInput,
  IndicatorInstance,
  IndicatorValuePoint,
} from '../../../types'
import type { Place } from '../../drawings/path'
import type { DrawApart } from '../../render/canvas2d/draw-apart'
import type { ChartHost } from '../chart-host'
import type { ChartLayers } from '../chart-layers'
import type { DrawnParts } from '../drawn-parts'
import type { PaneManager } from '../pane-manager'
import type { Plot } from '../plot'

const DASHES = { solid: [], dashed: [4, 4], dotted: [2, 2] }

type Row = { indicator: IndicatorInstance; top: number; height: number }

/** The one a pen follows: the middle of a band, and a line where that is all. */
const lineValue = (point: IndicatorValuePoint): number | null => {
  const { ts, value, middle, ...others } = point
  const all = [value, middle, ...Object.values(others)]
  const first = all.find((one) => typeof one === 'number' && isFinite(one))
  return typeof first === 'number' ? first : null
}

/** Indicators on the chart, and those with a pane of their own below it. */
export class IndicatorPainter {
  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly layers: ChartLayers,
    private readonly paneManager: PaneManager,
    private readonly parts: DrawnParts,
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
    const rows = this.rows()
    if (rows.length === 0) return

    ctx.fillStyle = this.host.store.theme.background
    ctx.fillRect(0, 0, width, indicatorHeight)
    for (const row of rows) this.paintRow(row)
  }

  /** Where the pen is in an indicator that is drawn bit by bit. */
  penOf(id: string): Place | null {
    const { indicators, indicatorResults } = this.host.store.getStateRef()
    const indicator = indicators.find((item) => item.id === id)
    const values = indicatorResults.get(id)?.values
    if (!indicator?.visible || !values) return null
    const series = this.host.store.seriesStore.getSeriesById(
      indicator.seriesId,
      { clone: false },
    )
    if (!series) return null

    const { width } = this.plot
    const x = width * this.parts.of(id)
    if (indicator.pane !== 'overlay') {
      // How high its line is there is something only its definition knows.
      const row = this.rows().find((item) => item.indicator.id === id)
      return row
        ? { x, y: this.plot.layout.mainHeight + row.top + row.height / 2 }
        : null
    }
    const { bars } = series
    const { toY } = this.plot.projectionOf(series.id)
    const viewport = this.plot.viewportOf(bars)
    let pen: Place | null = null
    forEachOnScreen({ bars, values, viewport, width }, (point, at) => {
      const price = lineValue(point)
      if (price !== null && (at <= x || !pen)) pen = { x: at, y: toY(price) }
    })
    return pen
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

  /** From the top down. Indicators that share a pane share its height. */
  private rows(): Array<Row> {
    const { indicatorHeight } = this.plot.layout
    const indicators = this.host.store
      .getStateRef()
      .indicators.filter((item) => item.visible && item.pane !== 'overlay')

    const share = (
      those: Array<IndicatorInstance>,
      top: number,
      height: number,
    ): Array<Row> => {
      const rowHeight = height / those.length
      return those.map((indicator, index) => ({
        indicator,
        top: top + index * rowHeight,
        height: rowHeight,
      }))
    }

    const layout = this.paneManager.getLayout()
    if (!layout?.hasUserPanes || layout.userPanes.length === 0) {
      return share(indicators, 0, indicatorHeight)
    }
    return layout.userPanes.flatMap((pane, index) =>
      share(
        indicators.filter(
          (item) =>
            item.paneId === pane.id ||
            item.pane === pane.id ||
            // One that names no pane goes to the first.
            (index === 0 && item.pane === 'separate' && !item.paneId),
        ),
        pane.top,
        pane.height,
      ),
    )
  }

  private paintRow({ indicator, top, height }: Row): void {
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

    const share = this.parts.of(indicator.id)
    this.drawApart(ctx, `Indicator ${indicator.type}`, () => {
      if (share < 1) {
        ctx.beginPath()
        ctx.rect(0, 0, this.plot.width * share, height)
        ctx.clip()
      }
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
