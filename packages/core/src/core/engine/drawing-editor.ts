import { isBuiltInTool } from '../drawings/built-in'
import { cloneDrawing } from '../drawings/clone'
import { findDrawingById, insertDrawing } from '../drawings/commands'
import { arrangeDrawings, layersOf, stepDrawing } from '../drawings/layers'
import { placeDrawing, pointsOf } from '../drawings/shape'
import { keepShape, moveTime } from '../drawings/transforms'
import { viewportSpan } from '../data/viewport-slicer'
import { DirtyFlags } from './dirty-flags'
import { DrawingAim, NO_KEYS } from './drawing-aim'
import { DrawingMaker } from './drawing-maker'
import { DrawingPlaces } from './drawing-place'
import { DrawingScene } from './drawing-scene'
import type {
  DrawingHandle,
  DrawingLayers,
  DrawingObject,
  DrawingPlace,
  DrawingPoint,
  DrawingRoom,
  DrawingRoomRequest,
  DrawingStep,
} from '../../types'
import type { Place } from '../drawings/path'
import type { DrawingRegistry } from '../drawings/registry'
import type { ChartHost } from './chart-host'
import type { HeldKeys } from './drawing-aim'
import type { DrawingHistory } from './drawing-history'
import type { DrawingsInHand } from './paint/drawing-painter'
import type { Plot } from './plot'

/** This close to a handle takes hold of it, in pixels. */
const HANDLE_REACH = 9

/** A hand is never quite still while it clicks. */
const STILL = 3

/** What somebody has hold of: a drawing, or one of its handles. */
type Grip = {
  original: DrawingObject
  from: Place
  handleId: string | null
  hasMoved: boolean
}

export type DrawingPick = { drawing: DrawingObject; handle?: DrawingHandle }

/** Makes, moves and reshapes drawings, with the pointer and by name. */
export class DrawingEditor {
  readonly scene: DrawingScene

  /** The tool in hand, and what is being made with it. */
  readonly maker: DrawingMaker

  /** What the pointer is on. */
  private picked: DrawingPick | null = null

  private grip: Grip | null = null

  /** Told by the host: shown and not there, or there and shown differently. */
  private shown: {
    ghost: DrawingObject | null
    layers: DrawingLayers | null
    hoveredId: string | null
    writingId: string | null
  } = { ghost: null, layers: null, hoveredId: null, writingId: null }

  /** The measurement that is there. It goes when nobody looks at it. */
  private measurementId: string | null = null

  /** The tool goes away because its drawing is finished. */
  private isPuttingDown = false

  private readonly aiming: DrawingAim

  private readonly places: DrawingPlaces

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly registry: DrawingRegistry,
    private readonly history: DrawingHistory,
  ) {
    this.scene = new DrawingScene(host, plot, registry)
    this.aiming = new DrawingAim(host, plot, this.scene)
    this.places = new DrawingPlaces(host, plot, this.scene)
    this.maker = new DrawingMaker(host, this.scene, this.aiming, (drawing) =>
      this.keep(drawing),
    )
  }

  get selected(): DrawingObject | null {
    return this.find(this.host.store.getStateRef().selectedDrawingId)
  }

  /** Somebody is moving a drawing or pulling at it. */
  get isHolding(): boolean {
    return this.grip?.hasMoved ?? false
  }

  /** The drawing somebody has hold of, and by which handle. */
  get held(): DrawingPick | null {
    const { grip, picked } = this
    const drawing = grip && this.find(grip.original.id)
    if (!drawing) return null
    const isTheSame = picked?.handle?.id === grip.handleId
    return { drawing, handle: isTheSame ? picked?.handle : undefined }
  }

  /** For whoever paints the next frame. */
  get inHand(): DrawingsInHand {
    const { ghost, hoveredId, layers, writingId } = this.shown
    const { drawings } = this.host.store.getStateRef()
    return {
      draft: this.maker.inHand,
      ghost: this.maker.ghost ?? ghost,
      arranged: layers && arrangeDrawings(drawings, layers),
      hoveredId: this.picked?.drawing.id ?? hoveredId,
      handleId: this.grip?.handleId ?? this.picked?.handle?.id ?? null,
      writingId,
    }
  }

  find(id: string | null): DrawingObject | null {
    return findDrawingById(this.host.store.getStateRef().drawings, id)
  }

  /**
   * The drawing at a place. The handles of the selected one come first, then
   * what is in front.
   */
  pick(x: number, y: number, reach = 1): DrawingPick | null {
    if (!this.host.store.seriesStore.getPrimarySeriesRef()) return null

    const { selected } = this
    if (selected?.visible && !selected.locked) {
      const near = this.handlesOf(selected)
        .map((handle) => ({
          handle,
          distance: Math.hypot(x - handle.x, y - handle.y),
        }))
        .filter(({ distance }) => distance <= HANDLE_REACH * reach)
        .sort((a, b) => a.distance - b.distance)
      if (near.length > 0) return { drawing: selected, handle: near[0].handle }
    }

    const { drawings } = this.host.store.getStateRef()
    const fromBack = [
      ...drawings.filter((drawing) => drawing.behindSeries),
      ...drawings.filter((drawing) => !drawing.behindSeries),
    ]
    let nearest: DrawingObject | null = null
    let distance = Infinity
    for (const drawing of fromBack) {
      if (!drawing.visible) continue
      let away: number | null
      try {
        away = this.scene.distanceTo(drawing, x, y, reach)
      } catch {
        // It cannot be drawn either, and there the console hears about it.
        continue
      }
      if (away !== null && away <= distance) {
        nearest = drawing
        distance = away
      }
    }
    return nearest && { drawing: nearest }
  }

  // ── With the pointer ──

  /** The pointer is on this now. */
  hover(picked: DrawingPick | null): void {
    const before = this.picked
    this.picked = picked
    if (
      before?.drawing.id !== picked?.drawing.id ||
      before?.handle?.id !== picked?.handle?.id
    ) {
      this.redraw()
    }
  }

  /** Takes hold of a drawing that is there. */
  grab({ drawing, handle }: DrawingPick, x: number, y: number): void {
    this.host.store.setSelectedDrawingId(drawing.id)
    if (drawing.locked) return
    this.history.beginDrag()
    this.grip = {
      original: cloneDrawing(drawing),
      from: { x, y },
      handleId: handle?.id ?? null,
      hasMoved: false,
    }
    this.redraw()
  }

  /** The pointer is here now. False if there is no drawing in hand. */
  dragTo(x: number, y: number, keys: HeldKeys = NO_KEYS): boolean {
    const { grip } = this
    if (!grip) return false
    if (!grip.hasMoved) {
      const { from } = grip
      if (Math.hypot(x - from.x, y - from.y) <= STILL) return true
      grip.hasMoved = true
    }
    // The host has removed it.
    if (!this.find(grip.original.id)) return true
    this.host.store.setDrawing(
      grip.handleId === null
        ? this.moved(grip, x, y, keys)
        : this.resized(grip.original, grip.handleId, x, y, keys),
    )
    this.redraw()
    return true
  }

  /** Leaves the drawing in hand as it is. */
  letGo(): void {
    if (!this.grip) return
    this.grip = null
    this.history.endDrag()
    this.redraw()
  }

  /** Escape: one thing after the other. False if there was nothing to leave. */
  cancel(): boolean {
    const { store } = this.host
    const { grip } = this
    if (grip) {
      if (grip.hasMoved && this.find(grip.original.id)) {
        store.setDrawing(grip.original)
      }
      this.letGo()
      return true
    }
    if (this.maker.drop()) return true
    if (this.maker.hasTool) {
      store.setActiveTool(null)
      this.maker.followTool()
      return true
    }
    if (store.getStateRef().selectedDrawingId === null) return false
    this.select(null)
    return true
  }

  // ── By name ──

  select(id: string | null): void {
    this.host.store.setSelectedDrawingId(this.find(id) && id)
    this.followSelection()
  }

  removeSelected(): boolean {
    const { selected } = this
    if (!selected) return false
    this.host.store.removeDrawing(selected.id)
    return true
  }

  toggleLocked(): void {
    this.patchSelected((drawing) => ({ locked: !drawing.locked }))
  }

  toggleVisible(): void {
    this.patchSelected((drawing) => ({ visible: drawing.visible === false }))
  }

  /** Which drawings are behind the candles and which in front, back to front. */
  arrange(layers: DrawingLayers): void {
    this.shown.layers = null
    this.replaceWith(
      arrangeDrawings(this.host.store.getStateRef().drawings, layers),
    )
  }

  step(id: string, to: DrawingStep): void {
    this.replaceWith(
      stepDrawing(this.host.store.getStateRef().drawings, id, to),
    )
  }

  /** The same once more, a little up and to the right, and selected. */
  duplicate(id: string): DrawingObject | null {
    const drawing = this.find(id)
    if (!drawing) return null
    const { bars, height } = this.plot
    const place = this.byPixels(bars.length > 0 ? 4 : 0, -height * 0.045)
    const copy = {
      ...(isBuiltInTool(drawing.type)
        ? placeDrawing(cloneDrawing(drawing), place)
        : cloneDrawing(drawing)),
      id: `draw_${Math.random().toString(36).slice(2, 10)}`,
      locked: false,
    }
    this.replaceWith(
      insertDrawing(this.host.store.getStateRef().drawings, copy, id),
    )
    this.select(copy.id)
    return copy
  }

  /** Shows a drawing that is not there: what a tool would draw. */
  showGhost(ghost: DrawingObject | null): void {
    this.shown.ghost = ghost
    this.redraw()
  }

  /** Shows the drawings in an order somebody has not decided on yet. */
  showArranged(layers: DrawingLayers | null): void {
    this.shown.layers = layers
    this.redraw()
  }

  /** Shows a drawing as if the pointer was on it. */
  showHovered(id: string | null): void {
    this.shown.hoveredId = id
    this.redraw()
  }

  /** Its words are not painted while a field of the host stands there. */
  showWriting(id: string | null): void {
    this.shown.writingId = id
    this.redraw()
  }

  get layers(): DrawingLayers {
    return layersOf(this.host.store.getStateRef().drawings)
  }

  placeOf(id: string): DrawingPlace | null {
    const drawing = this.find(id)
    return drawing?.visible
      ? this.places.of(drawing, this.isHolding && this.held?.drawing.id === id)
      : null
  }

  /** The place of the one somebody works on. */
  get placeInHand(): DrawingPlace | null {
    const id =
      this.shown.writingId ?? this.host.store.getStateRef().selectedDrawingId
    return id === null ? null : this.placeOf(id)
  }

  roomBeside({ id, ...room }: DrawingRoomRequest): DrawingRoom | null {
    const drawing = this.find(id)
    return drawing && this.places.roomBeside(drawing, room)
  }

  /** Asks the host for the words of a drawing. False if it has none. */
  askForWords(drawing: DrawingObject, isNew = false): boolean {
    const hasContent = drawing.type === 'text' || drawing.type === 'callout'
    if (drawing.locked) return false
    if (!hasContent && !this.scene.figureOf(drawing)?.words) return false
    const text = (hasContent ? drawing.content : drawing.label) ?? ''
    this.host.store.emitEvent({
      type: 'drawingWordsRequest',
      payload: { drawingId: drawing.id, text, isNew },
    })
    if (hasContent) this.host.options().onRequestTextInput?.(drawing.id, text)
    return true
  }

  /** The store has another tool in hand. */
  followTool(): void {
    const { activeTool } = this.host.store.getStateRef()
    this.maker.followTool()
    if (this.maker.hasTool) this.hover(null)
    if (activeTool !== 'measure' && !this.isPuttingDown) {
      this.removeMeasurement()
    }
  }

  /** The store has another drawing selected. */
  followSelection(): void {
    const { activeTool, selectedDrawingId } = this.host.store.getStateRef()
    if (activeTool === 'measure' || this.isPuttingDown) return
    if (selectedDrawingId !== this.measurementId) this.removeMeasurement()
  }

  /** A measurement lasts as long as somebody looks at it. */
  private removeMeasurement(): void {
    const id = this.measurementId
    this.measurementId = null
    if (this.find(id)) this.host.store.removeDrawing(id as string)
  }

  /** What was made with a tool becomes one of the drawings. */
  private keep(drawing: DrawingObject): void {
    const { store } = this.host
    const isOnce = store.interaction.drawingToolMode === 'single-use'
    const isMeasurement = drawing.type === 'measure'
    // There is only one measurement at a time.
    if (isMeasurement) this.removeMeasurement()

    this.isPuttingDown = true
    try {
      store.addDrawing(drawing)
      if (isMeasurement) this.measurementId = drawing.id
      if (isOnce) store.setActiveTool(null)
      const isForWriting = drawing.type === 'text' || drawing.type === 'callout'
      if (isOnce || isForWriting) store.setSelectedDrawingId(drawing.id)
      // Once the drawing is where it belongs.
      if (isForWriting) queueMicrotask(() => this.askForWords(drawing, true))
    } finally {
      this.isPuttingDown = false
    }
  }

  private handlesOf(drawing: DrawingObject): Array<DrawingHandle> {
    try {
      const figure = this.scene.figureOf(drawing, true)
      if (figure) return figure.handles
      const { toX, toY } = this.scene
      return this.registry.get(drawing.type)?.getHandles(drawing, toX, toY) ?? []
    } catch {
      return []
    }
  }

  private patchSelected(
    patch: (drawing: DrawingObject) => Partial<DrawingObject>,
  ): void {
    const { selected } = this
    if (selected) this.host.store.patchDrawing(selected.id, patch(selected))
  }

  private replaceWith(drawings: Array<DrawingObject>): void {
    if (drawings !== this.host.store.getStateRef().drawings) {
      this.host.store.setDrawings(drawings)
    }
    this.redraw()
  }

  private redraw(): void {
    this.host.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
  }

  /**
   * Every point so many bars and pixels further. On a logarithmic axis that
   * keeps the shape somebody sees, which the same amount of money would not.
   */
  private byPixels(
    slots: number,
    pixels: number,
  ): (point: DrawingPoint) => DrawingPoint {
    const { bars, projection } = this.plot
    return ({ ts, price }) => ({
      ts:
        slots === 0 || Number.isNaN(ts) || bars.length === 0
          ? ts
          : moveTime(bars, ts, slots),
      price:
        pixels === 0
          ? price
          : projection.toPrice(projection.toY(price) + pixels),
    })
  }

  private moved(
    { original, from }: Grip,
    x: number,
    y: number,
    keys: HeldKeys,
  ): DrawingObject {
    if (!isBuiltInTool(original.type)) {
      const [start, end] = [from, { x, y }].map(
        (at) => this.aiming.at({ ...at, keys: { shift: false, alt: true } }).point,
      )
      const moved = this.registry
        .get(original.type)
        ?.onShift?.(original, end.ts - start.ts, end.price - start.price)
      return moved
        ? keepShape(original, moved, start, end, this.plot.bars)
        : original
    }

    const barWidth =
      this.plot.width / viewportSpan(this.host.store.getStateRef().viewport)
    let slots = Math.round((x - from.x) / barWidth)
    let pixels = y - from.y
    if (keys.shift) {
      // Along one axis only, the one it went further on.
      if (Math.abs(x - from.x) > Math.abs(pixels)) pixels = 0
      else slots = 0
    }
    const isLevel = original.type === 'hline' || original.type === 'hray'
    if (isLevel || original.type === 'crossline') {
      // What stands for a price is moved to one, with the magnet too.
      const [point] = pointsOf(original)
      const startY = this.scene.toY(point.price)
      const { caught, point: aimed } = this.aiming.at({
        x,
        y: startY + pixels,
        keys,
      })
      if (caught) {
        const moved = this.byPixels(slots, 0)
        return placeDrawing(original, (before) => ({
          ts: moved(before).ts,
          price: aimed.price,
        }))
      }
    }
    return placeDrawing(original, this.byPixels(slots, pixels))
  }

  private resized(
    drawing: DrawingObject,
    handleId: string,
    x: number,
    y: number,
    keys: HeldKeys,
  ): DrawingObject {
    const { point } = this.aiming.at({
      x,
      y,
      keys,
      from: neighborOf(drawing, handleId),
    })
    return (
      this.registry
        .get(drawing.type)
        ?.onHandleResize?.(drawing, handleId, point, this.scene.scales) ??
      drawing
    )
  }
}

/** The point next to the one of a handle: with Shift it goes straight on. */
const neighborOf = (
  drawing: DrawingObject,
  handleId: string,
): DrawingPoint | null => {
  const points = pointsOf(drawing)
  if (handleId === 'start') return points[1] ?? null
  if (handleId === 'end') return points[0] ?? null
  const index = Number(/^p(\d+)$/.exec(handleId)?.[1] ?? NaN)
  return points[index - 1] ?? points[index + 1] ?? null
}
