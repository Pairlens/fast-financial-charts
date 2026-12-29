import { distanceToFigure } from '../drawings/hit-test'
import { paintOf } from '../drawings/paint'
import { LINE_REACH } from '../drawings/registry'
import {
  timeInsideBar,
  toXFromTs,
  toXInsideBar,
  toYFromPrice,
} from '../drawings/transforms'
import { createDrawingWriter } from '../drawings/writer'
import type {
  ChartTheme,
  DrawingObject,
  DrawingPlot,
  DrawingPoint,
} from '../../types'
import type { DrawingFigure, FigureView } from '../drawings/figure'
import type { FigurePaint } from '../drawings/paint'
import type { DrawingRegistry } from '../drawings/registry'
import type { DrawingWriter } from '../drawings/writer'
import type { ChartHost } from './chart-host'
import type { Plot } from './plot'

type Known = {
  figure: DrawingFigure | null
  isSelected: boolean
  /** The prices of the last bar when it was worked out. */
  bar: number
}

const isOther = (now: Array<unknown>, before: Array<unknown>): boolean =>
  now.some((value, index) => value !== before[index])

/** Whether a drawing reads the bars, whose last one changes with every tick. */
export const followsPrice = ({ type }: DrawingObject): boolean =>
  type === 'long-position' ||
  type === 'short-position' ||
  type === 'anchored-vwap' ||
  type.startsWith('custom:')

/**
 * What the drawings look like where the chart is now. The painter and the
 * pointer both ask here, so what is taken hold of is what is seen.
 */
export class DrawingScene {
  /** A figure is worked out once, until the chart or the drawing moves. */
  private known = new WeakMap<DrawingObject, Known>()

  private writerOfNow: DrawingWriter | null = null

  private writtenFrom: Array<unknown> = []

  /** Where the chart was when the figures were worked out. */
  private place: Array<unknown> = []

  private lastBar: Array<unknown> = []

  private bar = 0

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    readonly registry: DrawingRegistry,
  ) {}

  /** Notices that the window, the prices, the size or the words changed. */
  private look(): void {
    const { bars, projection, width } = this.plot
    const { range, mode, basePrice, height } = projection
    const { viewport } = this.host.store.getStateRef()
    const place = [
      range.min,
      range.max,
      mode,
      basePrice,
      height,
      width,
      viewport.startIndex,
      viewport.endIndex,
      bars.length,
      bars[0]?.ts,
      this.host.options().localization,
    ]
    if (isOther(place, this.place)) {
      this.place = place
      this.known = new WeakMap()
    }
    const last = bars.at(-1)
    const lastBar = [last?.close, last?.high, last?.low, last?.volume]
    if (isOther(lastBar, this.lastBar)) {
      this.lastBar = lastBar
      this.bar += 1
    }
  }

  /** It remembers what it wrote, so it is the same one while the chart moves. */
  get writer(): DrawingWriter {
    const { projection, bars } = this.plot
    const { mode, basePrice, toScale } = projection
    const { localization } = this.host.options()
    const { pricePrecision } =
      this.host.store.seriesStore.getPrimarySeriesRef() ?? {}
    const from = [
      localization,
      pricePrecision,
      mode,
      basePrice,
      bars.length,
      bars[0]?.ts,
    ]
    if (!this.writerOfNow || isOther(from, this.writtenFrom)) {
      this.writtenFrom = from
      this.writerOfNow = createDrawingWriter({
        localization,
        pricePrecision: mode === 'indexedTo100' ? 2 : pricePrecision,
        bars,
        toScale,
        isPercentScale: mode === 'percentage',
      })
    }
    return this.writerOfNow
  }

  readonly toX = (ts: number): number =>
    toXFromTs(ts, this.plot.drawingTransform())

  readonly toY = (price: number): number =>
    toYFromPrice(price, this.plot.drawingTransform())

  private readonly toXInside = (ts: number): number =>
    toXInsideBar(ts, this.plot.drawingTransform())

  /** Also between two bars, for a line that is drawn by hand. */
  readonly toPoint = (x: number, y: number): DrawingPoint => ({
    ts: timeInsideBar(x, this.plot.drawingTransform()),
    price: this.plot.projection.toPrice(y),
  })

  get scales(): DrawingPlot {
    return { toX: this.toX, toY: this.toY, toPoint: this.toPoint }
  }

  /** Null for a shape of the host, which draws itself. */
  figureOf(drawing: DrawingObject, isSelected = false): DrawingFigure | null {
    this.look()
    const known = this.known.get(drawing)
    if (
      known &&
      known.isSelected === isSelected &&
      (known.bar === this.bar || !followsPrice(drawing))
    ) {
      return known.figure
    }

    const view: FigureView = {
      bars: this.plot.bars,
      width: this.plot.width,
      height: this.plot.height,
      toX: this.toX,
      toY: this.toY,
      toXInside: this.toXInside,
      writer: this.writer,
      isSelected,
    }
    const figure = this.registry.figureOf(drawing, view)
    this.known.set(drawing, { figure, isSelected, bar: this.bar })
    return figure
  }

  get theme(): ChartTheme {
    return this.host.store.theme
  }

  paintOf(drawing: DrawingObject): FigurePaint {
    return paintOf(drawing, this.theme)
  }

  /**
   * How far a place is from a drawing, or null if that is too far to take hold
   * of it. `reach` makes up for a finger, which is wider than a pointer.
   */
  distanceTo(
    drawing: DrawingObject,
    x: number,
    y: number,
    reach = 1,
  ): number | null {
    const figure = this.figureOf(drawing)
    if (figure) {
      const { fonts } = this.paintOf(drawing)
      const distance = distanceToFigure(figure, { x, y }, fonts)
      return distance <= LINE_REACH * reach ? distance : null
    }
    const hit = this.registry.get(drawing.type)?.hitTest({
      drawing,
      x,
      y,
      bars: this.plot.bars,
      toX: this.toX,
      toY: this.toY,
    })
    return hit ? hit.distance : null
  }
}
