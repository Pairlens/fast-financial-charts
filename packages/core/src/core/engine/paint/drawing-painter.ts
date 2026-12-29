import { isOnPlot } from '../../data/price-projection'
import { findDrawingById } from '../../drawings/commands'
import {
  paintFills,
  paintHandles,
  paintLines,
  paintMark,
  paintTags,
} from '../../drawings/paint'
import { partOfFigure } from '../../drawings/part-drawn'
import { placeTag } from '../../drawings/tag-layout'
import { inkOn, legible } from '../../render/legible'
import { textWidth } from '../../render/text-width'
import { followsPrice } from '../drawing-scene'
import type { DrawingObject, DrawingPoint } from '../../../types'
import type { DrawingFigure, FigureColor } from '../../drawings/figure'
import type { FigurePaint, FigureState } from '../../drawings/paint'
import type { PartDrawn } from '../../drawings/part-drawn'
import type { Place } from '../../drawings/path'
import type { AxisMarks, AxisTag } from '../../render/canvas2d/axis-marks'
import type { DrawApart } from '../../render/canvas2d/draw-apart'
import type { ChartHost } from '../chart-host'
import type { DrawingScene } from '../drawing-scene'
import type { DrawnParts } from '../drawn-parts'
import type { Plot } from '../plot'

/** What is going on with the drawings, and is not in the store. */
export type DrawingsInHand = {
  /** The one that is being made, and the points of it that are there. */
  draft: { drawing: DrawingObject; placed: Array<DrawingPoint> } | null
  /** One that is only shown: what a tool would draw. */
  ghost: DrawingObject | null
  /** The drawings in the order they would have, while somebody tries one. */
  arranged: Array<DrawingObject> | null
  /** The one the pointer is on, or on whose row in a list it is. */
  hoveredId: string | null
  /** The handle the pointer is on, of the selected one. */
  handleId: string | null
  /** Its words are being written in a field of the host. */
  writingId: string | null
}

type Item = {
  drawing: DrawingObject
  figure: DrawingFigure | null
  paint: FigurePaint
  state: FigureState
  /** Handles, and the reach on the axes. */
  isOpen: boolean
  isWriting: boolean
  /** Below 1 a pen is still busy with it. */
  share: number
}

/** A lock or a bell is this far above the first point. */
const MARK_ABOVE = 14.5

/** From its middle to its edge, and a little more. */
const MARK_SIZE = 11.5

/** Handles on a phone or a tablet, next to the ones for a mouse. */
const FOR_A_FINGER = 1.6

const isForFingers = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/**
 * Draws the drawings, in two parts. Shading and what is behind the candles go
 * on the ground below them; lines, words and handles on the layer above.
 */
export class DrawingPainter {
  /** From the back to the front. */
  private items: Array<Item> = []

  /** What the ground was painted from the last time. */
  private painted: Array<unknown> = []

  private readonly handleSize = isForFingers() ? FOR_A_FINGER : 1

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly scene: DrawingScene,
    private readonly parts: DrawnParts,
    private readonly drawApart: DrawApart,
    /** Only to measure with, before anything is drawn. */
    private readonly ctx: CanvasRenderingContext2D,
  ) {}

  /** Before a frame: what there is to draw. */
  prepare(hand: DrawingsInHand): void {
    const { drawings, selectedDrawingId } = this.host.store.getStateRef()
    const all = hand.arranged ?? drawings
    const seen = all.filter((drawing) => drawing.visible)
    this.items = [
      ...seen.filter((drawing) => drawing.behindSeries),
      ...seen.filter((drawing) => !drawing.behindSeries),
    ].map((drawing) => {
      const isSelected = drawing.id === selectedDrawingId
      const isWriting = drawing.id === hand.writingId
      const isOpen = isSelected && !drawing.locked && !isWriting
      return this.itemOf(drawing, isOpen, isWriting, {
        isBehind: drawing.behindSeries,
        isSelected: isSelected && !drawing.locked,
        isHovered:
          drawing.id === hand.hoveredId ? !isOpen : isSelected && !isOpen,
      })
    })
    if (hand.draft) {
      this.items.push(this.itemOf(hand.draft.drawing, false, false, {}))
    }
    if (hand.ghost) {
      this.items.push(
        this.itemOf(hand.ghost, false, false, { isGhost: true }),
      )
    }
  }

  /**
   * Whether the ground has to be drawn again although the window did not move.
   * It is a canvas as large as the chart, and a tick leaves it alone if it can.
   */
  isGroundStale(hasTicked: boolean): boolean {
    const { range, mode, basePrice, height } = this.plot.projection
    const onGround = this.items.filter(
      ({ drawing, figure }) =>
        drawing.behindSeries || (figure !== null && figure.fills.length > 0),
    )
    const now =
      onGround.length === 0
        ? []
        : [
            range.min,
            range.max,
            mode,
            basePrice,
            height,
            this.host.store.theme,
            ...onGround.flatMap(({ drawing, state, share }) => [
              drawing,
              state.isHovered,
              share,
            ]),
          ]
    const isStale =
      now.length !== this.painted.length ||
      now.some((value, index) => value !== this.painted[index]) ||
      (hasTicked && onGround.some(({ drawing }) => followsPrice(drawing)))
    this.painted = now
    return isStale
  }

  /** On the layer below the candles. */
  paintGround(ctx: CanvasRenderingContext2D): void {
    this.onPlot(ctx, () => {
      for (const item of this.items) {
        const { drawing, figure, paint } = item
        this.apart(ctx, item, () => {
          if (figure) paintFills(ctx, figure, paint)
          if (drawing.behindSeries) this.paintBody(ctx, item)
        })
      }
    })
  }

  /** On the layer above them. */
  paint(ctx: CanvasRenderingContext2D, hand: DrawingsInHand): void {
    this.onPlot(ctx, () => {
      for (const item of this.items) {
        this.apart(ctx, item, () => {
          if (!item.drawing.behindSeries) this.paintBody(ctx, item)
          this.paintWords(ctx, item)
        })
      }
      if (hand.draft) {
        const { drawing, placed } = hand.draft
        const handles = placed.map((point, index) => ({
          id: `${index}`,
          x: this.scene.toX(point.ts),
          y: this.scene.toY(point.price),
        }))
        paintHandles(
          ctx,
          handles,
          this.scene.paintOf(drawing),
          null,
          this.handleSize,
        )
      }
      for (const { drawing, figure, isOpen, paint } of this.items) {
        if (!isOpen) continue
        const handles =
          figure?.handles ??
          this.scene.registry
            .get(drawing.type)
            ?.getHandles(drawing, this.scene.toX, this.scene.toY) ??
          []
        paintHandles(ctx, handles, paint, hand.handleId, this.handleSize)
      }
    })
  }

  /** Where the pen is in a drawing that is drawn bit by bit. */
  penOf(id: string): Place | null {
    const drawing = findDrawingById(this.host.store.getStateRef().drawings, id)
    let pen: Place | null = null
    if (!drawing) return pen
    this.drawApart(this.ctx, `Drawing ${drawing.type}`, () => {
      const figure = this.scene.figureOf(drawing)
      if (figure) pen = this.partOf(drawing, figure).pen
    })
    return pen
  }

  private partOf(drawing: DrawingObject, figure: DrawingFigure): PartDrawn {
    const { width, height } = this.plot
    return partOfFigure(
      figure,
      this.parts.of(drawing.id),
      { x: 0, y: 0, width, height },
      this.scene.paintOf(drawing).fonts,
      (text, font) => textWidth(this.ctx, text, font),
    )
  }

  /** What the drawings have on the axes. */
  marks(): AxisMarks {
    const { projection } = this.plot
    const { writer, toX, toY } = this.scene
    const { theme } = this.host.store
    const marks: AxisMarks = { prices: [], times: [], reach: null }

    const tag = (
      { paint, state }: Item,
      at: number,
      text: string,
      color?: FigureColor,
      isSoft = false,
    ): AxisTag => {
      const fill = color ? paint[color] : paint.hue
      return {
        at,
        text,
        fill,
        ink: color === 'ink' ? paint.ground : inkOn(fill),
        line: legible(fill, theme.axisBackground, 'text'),
        isSoft,
        isGhost: state.isGhost,
      }
    }
    const addPrice = (
      item: Item,
      price: number,
      color?: FigureColor,
      isSoft?: boolean,
    ): void => {
      const y = toY(price)
      if (!isOnPlot(y, projection)) return
      marks.prices.push(tag(item, y, writer.onAxis(price), color, isSoft))
    }
    const addTime = (item: Item, ts: number, isSoft?: boolean): void => {
      const x = toX(ts)
      if (x < 0 || x > this.plot.width) return
      marks.times.push(tag(item, x, writer.time(ts), undefined, isSoft))
    }

    for (const item of this.items) {
      const { figure, isOpen, paint } = item
      if (!figure) continue
      for (const { price, color } of figure.prices) addPrice(item, price, color)
      for (const ts of figure.times) addTime(item, ts)

      const { reach } = figure
      if (!isOpen || reach.length === 0) continue
      const hasTags = figure.prices.length > 0
      const prices = reach.map(({ price }) => price)
      const times = reach.map(({ ts }) => ts)
      const [low, high] = [Math.min(...prices), Math.max(...prices)]
      const [from, to] = [Math.min(...times), Math.max(...times)]
      if (!hasTags && low !== high) {
        addPrice(item, high, undefined, true)
        addPrice(item, low, undefined, true)
      }
      if (figure.times.length === 0 && from !== to) {
        addTime(item, from, true)
        addTime(item, to, true)
      }
      const { width } = this.plot
      const { height } = projection
      const inside = (value: number, end: number): number =>
        Math.max(0, Math.min(end, value))
      // On an inverted axis the lower price is further up.
      const ys = [toY(low), toY(high)]
      marks.reach = {
        color: paint.hue,
        top: inside(Math.min(...ys), height),
        bottom: inside(Math.max(...ys), height),
        left: inside(toX(from), width),
        right: inside(toX(to), width),
      }
    }
    return marks
  }

  private itemOf(
    drawing: DrawingObject,
    isOpen: boolean,
    isWriting: boolean,
    state: FigureState,
  ): Item {
    let figure: DrawingFigure | null = null
    const share = this.parts.of(drawing.id)
    // A drawing without the points it needs does not take the others along.
    this.drawApart(this.ctx, `Drawing ${drawing.type}`, () => {
      figure = this.scene.figureOf(drawing, isOpen)
      if (figure && share < 1) figure = this.partOf(drawing, figure).figure
    })
    const paint = this.scene.paintOf(drawing)
    return { drawing, figure, paint, state, isOpen, isWriting, share }
  }

  /** Its lines, or all of a shape that draws itself. */
  private paintBody(
    ctx: CanvasRenderingContext2D,
    { drawing, figure, paint, state }: Item,
  ): void {
    const { width, height } = this.plot
    if (figure) {
      const plot = { x: 0, y: 0, width, height }
      paintLines(ctx, figure, paint, state, plot)
      return
    }
    this.scene.registry.get(drawing.type)?.render({
      ctx,
      drawing,
      width,
      height,
      bars: this.plot.bars,
      toX: this.scene.toX,
      toY: this.scene.toY,
      theme: this.scene.theme,
    })
  }

  private paintWords(
    ctx: CanvasRenderingContext2D,
    { drawing, figure, paint, state, isWriting, share }: Item,
  ): void {
    if (!figure) return
    const { tags, words } = figure
    const shown = isWriting ? tags.filter((tag) => tag !== words) : tags
    paintTags(ctx, { ...figure, tags: shown }, paint, state)

    const marks = this.host.options().drawingMarks
    const mark = drawing.locked ? 'lock' : marks?.[drawing.id]
    if (!mark || isWriting || state.isGhost || share < 1) return
    const at = this.markPlace(figure)
    if (!at) return
    let y = at.y - MARK_ABOVE
    if (words && !isWriting) {
      // A name that begins there too has its place first.
      const { box } = placeTag(words, paint.fonts, (text, font) =>
        textWidth(ctx, text, font),
      )
      const isBeside =
        at.x + MARK_SIZE < box.x || at.x - MARK_SIZE > box.x + box.width
      const isApart = y + MARK_SIZE < box.y || y > box.y + box.height
      if (!isBeside && !isApart) y = box.y - MARK_SIZE
    }
    paintMark(ctx, mark, at.x, y, paint)
  }

  /** Above where the drawing begins, and not off the plot with it. */
  private markPlace({
    handles,
    reach,
    prices,
  }: DrawingFigure): { x: number; y: number } | null {
    const { width } = this.plot
    const first = reach[0] as DrawingPoint | undefined
    if (first) {
      return {
        x: Math.max(12, Math.min(width - 12, this.scene.toX(first.ts))),
        y: this.scene.toY(first.price),
      }
    }
    // A line right across the chart begins at its left end.
    const [handle] = handles
    if (!handle) return null
    return prices.length > 0 && handle.moves === 'price'
      ? { x: 12, y: handle.y }
      : { x: Math.max(12, handle.x), y: handle.y }
  }

  private apart(
    ctx: CanvasRenderingContext2D,
    { drawing, figure, share, state }: Item,
    draw: () => void,
  ): void {
    this.drawApart(ctx, `Drawing ${drawing.type}`, () => {
      if (state.isGhost) ctx.globalAlpha = 0.6
      // Nobody knows the lines of a shape that draws itself.
      if (!figure) ctx.globalAlpha *= share
      draw()
    })
  }

  /** What an anchor far outside is drawn towards stops at the axes. */
  private onPlot(ctx: CanvasRenderingContext2D, draw: () => void): void {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, this.plot.width, this.plot.height)
    ctx.clip()
    draw()
    ctx.restore()
  }
}
