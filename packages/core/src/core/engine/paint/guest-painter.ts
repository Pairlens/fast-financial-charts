import { createPriceProjection } from '../../data/price-projection'
import { betweenTimes, timeAtSlot } from '../../data/time-axis'
import {
  createCoordinateHelpers,
  createSeriesCoordinateHelpers,
} from '../../primitives/coordinates'
import type { PrimitiveZOrder, SeriesPrimitive } from '../../../types'
import type { CustomSeriesRegistry } from '../../custom-series/registry'
import type { CustomSeriesStore } from '../../custom-series/store'
import type { PrimitiveRegistry } from '../../primitives/registry'
import type { DrawApart } from '../../render/canvas2d/draw-apart'
import type { ChartHost } from '../chart-host'
import type { ChartLayers } from '../chart-layers'
import type { Plot } from '../plot'

/** What the host draws itself: primitives, and series of its own kind. */
export class GuestPainter {
  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly layers: ChartLayers,
    private readonly primitives: PrimitiveRegistry,
    private readonly customSeries: CustomSeriesStore,
    private readonly customSeriesTypes: CustomSeriesRegistry,
    private readonly drawApart: DrawApart,
  ) {}

  /** Whether any primitive lies behind the candles. */
  get hasPrimitivesBehind(): boolean {
    return (
      this.primitives.byZOrder('behindGrid').length > 0 ||
      this.primitives.byZOrder('behindSeries').length > 0
    )
  }

  /** What the primitives of one layer draw on the plot. */
  paintPrimitives(ctx: CanvasRenderingContext2D, zOrder: PrimitiveZOrder): void {
    for (const primitive of this.primitivesOf(zOrder)) {
      const { paneRenderer } = primitive
      if (!paneRenderer) continue
      this.drawApart(ctx, `Primitive ${primitive.id}`, () =>
        paneRenderer({
          ctx,
          width: this.plot.width,
          height: this.plot.height,
          ...this.view(),
        }),
      )
    }
  }

  /** What the primitives of one layer have on the axes, each from its corner. */
  paintPrimitiveAxes(zOrder: PrimitiveZOrder): void {
    const ctx = this.layers.overlay
    const { width, height, priceAxisWidth } = this.plot

    for (const primitive of this.primitivesOf(zOrder)) {
      const { priceAxisRenderer, timeAxisRenderer } = primitive

      if (priceAxisRenderer && priceAxisWidth > 0) {
        this.drawApart(ctx, `Primitive ${primitive.id}`, () => {
          ctx.translate(width, 0)
          const { priceRange, priceScaleMode, theme, coords } = this.view()
          priceAxisRenderer({
            ctx,
            width: priceAxisWidth,
            height,
            priceRange,
            priceScaleMode,
            theme,
            coords,
          })
        })
      }

      if (timeAxisRenderer) {
        this.drawApart(ctx, `Primitive ${primitive.id}`, () => {
          ctx.translate(0, height)
          const { viewport, bars, theme, coords } = this.view()
          timeAxisRenderer({
            ctx,
            width,
            height: theme.layout.timeAxisHeight,
            viewport,
            bars,
            theme,
            coords,
          })
        })
      }
    }
  }

  paintCustomSeries(): void {
    const ctx = this.layers.overlay
    const { width, height, bars: primaryBars } = this.plot
    const allSeries = this.customSeries.visible()
    if (allSeries.length === 0 || primaryBars.length === 0) return

    // By time and not by position: a series with a gap, or with less history,
    // has other bars at the same positions. It may go on after the last candle.
    const { viewport } = this.host.store.getStateRef()
    const from = timeAtSlot(primaryBars, Math.floor(viewport.startIndex))
    const to = timeAtSlot(primaryBars, Math.ceil(viewport.endIndex) + 1) - 1

    // Like the indicators: no ink on the axis.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()

    for (const series of allSeries) {
      const definition = this.customSeriesTypes.get(series.type)
      if (!definition || (series.paneId && series.paneId !== 'main')) continue

      const bars = series.computedBars
      const onScreen = betweenTimes(bars, from, to)
      const visibleBars = bars.slice(onScreen.start, onScreen.end + 1)
      if (visibleBars.length === 0) continue

      this.drawApart(ctx, `Series ${series.type}`, () => {
        // On the chart's scale, unless the definition brings a range of its own.
        const ownRange = definition.priceRange?.(visibleBars)
        const { mode } = this.plot.projection
        const projection = ownRange
          ? createPriceProjection(
              {
                range: ownRange,
                mode: mode === 'logarithmic' ? mode : 'normal',
                basePrice: 0,
              },
              height,
            )
          : this.plot.projection

        definition.renderer({
          ctx,
          width,
          height,
          viewport,
          bars,
          visibleBars,
          visibleStartIndex: onScreen.start,
          priceRange: projection.range,
          priceScaleMode: projection.mode,
          theme: this.host.store.theme,
          coords: createSeriesCoordinateHelpers(
            viewport,
            projection,
            width,
            primaryBars,
            bars,
          ),
          color: series.color ?? definition.defaultColor ?? '#2196F3',
        })
      })
    }

    ctx.restore()
  }

  /** The visible primitives of one layer whose series is on the chart. */
  private primitivesOf(zOrder: PrimitiveZOrder): Array<SeriesPrimitive> {
    const { seriesStore } = this.host.store
    return this.primitives
      .byZOrder(zOrder)
      .filter((item) => seriesStore.getSeriesById(item.seriesId, { clone: false }))
  }

  /** What every renderer of a primitive is told about the chart. */
  private view() {
    const { projection, bars, width } = this.plot
    const { viewport } = this.host.store.getStateRef()
    return {
      viewport,
      bars,
      priceRange: projection.range,
      priceScaleMode: projection.mode,
      theme: this.host.store.theme,
      coords: createCoordinateHelpers(viewport, projection, width, bars),
    }
  }
}
