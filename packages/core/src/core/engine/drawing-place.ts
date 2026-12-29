import { clipLine, flattenPath } from '../drawings/path'
import { tagColors } from '../drawings/paint'
import { measureAnywhere, placeTag } from '../drawings/tag-layout'
import { viewportSpan } from '../data/viewport-slicer'
import type {
  DrawingObject,
  DrawingPlace,
  DrawingRoom,
  DrawingRoomRequest,
} from '../../types'
import type { DrawingFigure } from '../drawings/figure'
import type { Box, Place } from '../drawings/path'
import type { ChartHost } from './chart-host'
import type { DrawingScene } from './drawing-scene'
import type { Plot } from './plot'

/** From a drawing to what stands beside it, and from there to the edge. */
const DISTANCE = 26
const EDGE = 8

/** Where along the drawing it is tried, in halves of what there is. */
const SHIFTS = [0, -0.5, 0.5, -1, 1]

/** Off the plot is worse than on any number of candles. */
const OFF_PLOT = 1000

const around = (places: Array<Place>): Box | null => {
  if (places.length === 0) return null
  const xs = places.map(({ x }) => x)
  const ys = places.map(({ y }) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

const corners = ({ x, y, width, height }: Box): Array<Place> => [
  { x, y },
  { x: x + width, y: y + height },
]

/** Says where the drawings are, for whoever puts something beside one. */
export class DrawingPlaces {
  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly scene: DrawingScene,
  ) {}

  of(drawing: DrawingObject, isHeld: boolean): DrawingPlace {
    const figure = this.figureOf(drawing)
    return {
      drawingId: drawing.id,
      box: this.boxOf(drawing, figure),
      words: figure && this.wordsOf(drawing, figure),
      isHeld,
    }
  }

  /**
   * Room for something small above or below a drawing, where it hides the
   * fewest candles.
   */
  roomBeside(
    drawing: DrawingObject,
    { width, height, inset }: Omit<DrawingRoomRequest, 'id'>,
  ): DrawingRoom | null {
    const figure = this.figureOf(drawing)
    const box = this.boxOf(drawing, figure)
    if (!box) return null
    const left = EDGE + (inset?.left ?? 0)
    const top = EDGE + (inset?.top ?? 0)
    const right = this.plot.width - EDGE - (inset?.right ?? 0) - width
    const bottom = this.plot.height - EDGE - (inset?.bottom ?? 0) - height
    const toX = (x: number): number => Math.max(left, Math.min(right, x))

    const rows = (figure?.grips ?? []).flatMap(flattenPath)
    const stride = Math.max(width, box.width) * 0.6
    const middle = box.x + box.width / 2 - width / 2
    let best: (DrawingRoom & { cost: number }) | null = null
    for (const shift of SHIFTS) {
      const x = toX(middle + shift * stride)
      const [from, to] = spanBetween(rows, x, x + width) ?? [
        box.y,
        box.y + box.height,
      ]
      for (const isBelow of [false, true]) {
        // What something else stands on is passed on the way out.
        const y = isBelow
          ? Math.max(top, to + DISTANCE)
          : Math.min(bottom, from - DISTANCE - height)
        const isOff = y < top || y > bottom
        const cost =
          Math.abs(shift) * 5 +
          (isOff ? OFF_PLOT : 0) +
          this.barsIn({ x, y: y - 4, width, height: height + 8 })
        if (!best || cost < best.cost) best = { x, y, isBelow, cost }
      }
    }
    if (best && best.cost < OFF_PLOT) {
      return { x: best.x, y: best.y, isBelow: best.isBelow }
    }
    // It is as high as the plot: next to it, or on it where there is no next.
    const y = box.y + box.height / 2 - height / 2
    const after = box.x + box.width + DISTANCE
    return {
      x: toX(after > right ? box.x - width - DISTANCE : after),
      y: Math.max(top, Math.min(bottom, y)),
      isBelow: false,
    }
  }

  private figureOf(drawing: DrawingObject): DrawingFigure | null {
    try {
      return this.scene.figureOf(drawing, true)
    } catch {
      return null
    }
  }

  /** What can be seen of the drawing itself, without what goes on for ever. */
  private boxOf(
    drawing: DrawingObject,
    figure: DrawingFigure | null,
  ): Box | null {
    const { toX, toY } = this.scene
    const { height, width } = this.plot
    const places: Array<Place> = figure
      ? [
          ...figure.handles,
          ...figure.reach.map(({ ts, price }) => ({
            x: toX(ts),
            y: toY(price),
          })),
          ...(figure.area ? corners(figure.area) : []),
        ]
      : (this.scene.registry
          .get(drawing.type)
          ?.getHandles(drawing, toX, toY) ?? [])
    if (figure?.words && figure.words.look !== 'name') {
      const { fonts } = this.scene.paintOf(drawing)
      places.push(
        ...corners(placeTag(figure.words, fonts, measureAnywhere).box),
      )
    }
    if (figure && places.length === 0) {
      places.push(...figure.lines.flatMap(({ path }) => flattenPath(path).flat()))
    }
    const all = around(places)
    if (
      !all ||
      all.x > width ||
      all.y > height ||
      all.x + all.width < 0 ||
      all.y + all.height < 0
    ) {
      return null
    }
    const x = Math.max(0, all.x)
    const y = Math.max(0, all.y)
    return {
      x,
      y,
      width: Math.min(width, all.x + all.width) - x,
      height: Math.min(height, all.y + all.height) - y,
    }
  }

  private wordsOf(
    drawing: DrawingObject,
    { words }: DrawingFigure,
  ): DrawingPlace['words'] {
    if (!words) return null
    const paint = this.scene.paintOf(drawing)
    const { box, fontSize } = placeTag(words, paint.fonts, measureAnywhere)
    return {
      ...box,
      text:
        drawing.type === 'text' || drawing.type === 'callout'
          ? drawing.content
          : (drawing.label ?? ''),
      fontSize,
      align: words.align,
      ...tagColors(words, paint, { isSelected: true }),
    }
  }

  /** How many bars something would stand on. */
  private barsIn({ x, y, width, height }: Box): number {
    const { bars } = this.plot
    const { viewport } = this.host.store.getStateRef()
    const perBar = this.plot.width / viewportSpan(viewport)
    const from = Math.max(0, Math.floor(viewport.startIndex + x / perBar))
    const to = Math.min(
      bars.length - 1,
      Math.floor(viewport.startIndex + (x + width) / perBar),
    )
    let count = 0
    for (let index = from; index <= to; index += 1) {
      const high = this.scene.toY(bars[index].high)
      const low = this.scene.toY(bars[index].low)
      if (Math.max(high, low) > y && Math.min(high, low) < y + height) {
        count += 1
      }
    }
    return count
  }
}

/** From where to where lines go up and down between two places on the x-axis. */
const spanBetween = (
  rows: Array<Array<Place>>,
  from: number,
  to: number,
): [number, number] | null => {
  const strip = { x: from, y: -1e6, width: to - from, height: 2e6 }
  let top = Infinity
  let bottom = -Infinity
  for (const row of rows) {
    for (let i = 1; i < row.length; i += 1) {
      const seen = clipLine(row[i - 1], row[i], strip)
      if (!seen) continue
      top = Math.min(top, seen.from.y, seen.to.y)
      bottom = Math.max(bottom, seen.from.y, seen.to.y)
    }
  }
  return top > bottom ? null : [top, bottom]
}
