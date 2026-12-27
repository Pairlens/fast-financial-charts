import { cloneDrawing } from '../drawings/clone'
import {
  keepShape,
  toDrawingPoint,
  toXFromTs,
  toYFromPrice,
} from '../drawings/transforms'
import { findDrawingById } from '../drawings/tools/select-tool'
import { DirtyFlags } from './dirty-flags'
import type {
  DrawingObject,
  DrawingPoint,
  DrawingToolType,
} from '../../types'
import type { DrawingRegistry } from '../drawings/registry'
import type { ChartHost } from './chart-host'
import type { DrawingHistory } from './drawing-history'
import type { Plot } from './plot'

/** This close to a handle takes hold of it, in pixels. */
const HANDLE_REACH = 8

/** This close to a straight line takes hold of it, in pixels. */
const LINE_REACH = 6

/** What somebody is doing to a drawing. */
type Edit =
  /** A new one, from where the pointer went down to where it is let go. */
  | { kind: 'draw'; id: string }
  /** A new one, a click for every point. `next` is the point to be placed. */
  | { kind: 'place points'; id: string; next: number }
  | { kind: 'move'; original: DrawingObject; from: DrawingPoint }
  | { kind: 'resize'; original: DrawingObject; handleId: string }

export type DrawingHit = { drawing: DrawingObject; handleId?: string }

/** Makes, moves and reshapes drawings with the pointer. */
export class DrawingEditor {
  private edit: Edit | null = null

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly registry: DrawingRegistry,
    private readonly history: DrawingHistory,
  ) {}

  /** A drawing waits for the click that places its next point. */
  get isPlacingPoints(): boolean {
    return this.edit?.kind === 'place points'
  }

  find(id: string | null): DrawingObject | null {
    return findDrawingById(this.host.store.getStateRef().drawings, id)
  }

  /** The drawing at a place. The handles of the selected one come first. */
  pick(x: number, y: number): DrawingHit | null {
    const state = this.host.store.getStateRef()
    if (!this.host.store.seriesStore.getPrimarySeriesRef()) return null

    const transform = this.plot.drawingTransform()
    const toX = (ts: number) => toXFromTs(ts, transform)
    const toY = (price: number) => toYFromPrice(price, transform)

    const selected = this.find(state.selectedDrawingId)
    if (selected) {
      const handle = this.registry
        .get(selected.type)
        ?.getHandles(selected, toX, toY)
        .find((item) => Math.hypot(x - item.x, y - item.y) <= HANDLE_REACH)
      if (handle) return { drawing: selected, handleId: handle.id }
    }

    let nearest: DrawingObject | null = null
    let reach = Infinity
    for (const drawing of state.drawings) {
      const definition = this.registry.get(drawing.type)
      if (!definition) continue

      let distance: number | undefined
      try {
        distance = definition.hitTest({
          drawing,
          x,
          y,
          bars: transform.bars,
          toX,
          toY,
        })?.distance
      } catch {
        // It cannot be drawn either, and there the console hears about it.
        continue
      }

      if (distance === undefined) {
        // A straight line across the whole chart is hard to miss.
        if (drawing.type === 'hline') distance = Math.abs(y - toY(drawing.price))
        if (drawing.type === 'vline') distance = Math.abs(x - toX(drawing.ts))
        if (distance === undefined || distance > LINE_REACH) continue
      }
      if (distance < reach) {
        nearest = drawing
        reach = distance
      }
    }
    return nearest && { drawing: nearest }
  }

  // ── With the pointer ──

  /** Starts a new drawing with the tool in hand. */
  start(tool: DrawingToolType, x: number, y: number): void {
    // There is only one measurement at a time.
    if (tool === 'measure') this.removeMeasurement()

    const pointCount = this.registry.get(tool)?.pointCount ?? 2

    this.history.beginDrag()
    const drawing = this.create(tool, this.pointAt(x, y))
    this.host.store.addDrawing(drawing)
    this.host.store.setSelectedDrawingId(drawing.id)
    this.edit =
      pointCount > 2 || pointCount === 0
        ? // The first point is there already.
          { kind: 'place points', id: drawing.id, next: 1 }
        : { kind: 'draw', id: drawing.id }
    this.redraw()
  }

  /** Takes hold of a drawing that is there. */
  grab({ drawing, handleId }: DrawingHit, x: number, y: number): void {
    this.host.store.setSelectedDrawingId(drawing.id)
    if (drawing.locked) return

    const original = cloneDrawing(drawing)
    this.history.beginDrag()
    this.edit = handleId
      ? { kind: 'resize', original, handleId }
      : { kind: 'move', original, from: this.pointAt(x, y) }
    this.redraw()
  }

  /** The pointer is here now. False if there is no drawing in hand. */
  dragTo(x: number, y: number): boolean {
    const { edit } = this
    if (!edit) return false
    const point = this.pointAt(x, y)

    if (edit.kind === 'draw' || edit.kind === 'place points') {
      const drawing = this.find(edit.id)
      // The host has removed it.
      if (!drawing) return true
      const definition = this.registry.get(drawing.type)
      const next =
        edit.kind === 'draw'
          ? definition?.onDrag?.(drawing, point)
          : definition?.onGhostPreview?.(drawing, point, edit.next)
      if (next) this.host.store.setDrawing(next)
    } else {
      this.host.store.setDrawing(
        edit.kind === 'move'
          ? this.moved(edit.original, edit.from, point)
          : this.resized(edit.original, edit.handleId, point),
      )
    }
    this.redraw()
    return true
  }

  /** A click for the next point of the drawing that waits for one. */
  placePoint(x: number, y: number): void {
    const { edit } = this
    if (edit?.kind !== 'place points') return
    const drawing = this.find(edit.id)
    if (!drawing) return
    const definition = this.registry.get(drawing.type)
    if (!definition?.onPointAdded) return

    this.host.store.setDrawing(
      definition.onPointAdded(drawing, this.pointAt(x, y), edit.next),
    )
    edit.next += 1

    // Without a number of points it goes on until a double click.
    const needed = definition.pointCount ?? 2
    if (needed > 0 && edit.next >= needed) this.finishPoints()
    this.redraw()
  }

  /** The pointer let go of what it had. */
  release(isDoubleClick: boolean): void {
    const { edit } = this
    if (edit?.kind === 'place points') {
      // The clicks count when the pointer goes down.
      if (isDoubleClick) this.finishPoints()
      return
    }
    if (edit?.kind === 'draw') this.finishDraft(edit.id)
    this.letGo()
  }

  /** Leaves the drawing in hand as it is. */
  letGo(): void {
    this.edit = null
    this.history.endDrag()
  }

  /** Escape: a drawing that is not finished goes away. */
  cancel(): void {
    const { edit } = this
    if (edit?.kind === 'draw' || edit?.kind === 'place points') {
      this.host.store.removeDrawing(edit.id)
    }
    this.letGo()
    this.redraw()
  }

  // ── By name ──

  removeSelected(): void {
    const { selectedDrawingId } = this.host.store.getStateRef()
    if (selectedDrawingId) this.host.store.removeDrawing(selectedDrawingId)
  }

  toggleLocked(): void {
    this.patchSelected((drawing) => ({ locked: !drawing.locked }))
  }

  toggleVisible(): void {
    this.patchSelected((drawing) => ({ visible: drawing.visible === false }))
  }

  /** A measurement lasts as long as its tool. */
  removeMeasurement(): void {
    const measurement = this.host.store
      .getStateRef()
      .drawings.find((drawing) => drawing.type === 'measure')
    if (measurement) this.host.store.removeDrawing(measurement.id)
  }

  private patchSelected(
    patch: (drawing: DrawingObject) => Partial<DrawingObject>,
  ): void {
    const drawing = this.find(this.host.store.getStateRef().selectedDrawingId)
    if (drawing) this.host.store.patchDrawing(drawing.id, patch(drawing))
  }

  /** The moment and the price at a place, on a bar's own prices with snap. */
  private pointAt(x: number, y: number): DrawingPoint {
    return toDrawingPoint(
      x,
      y,
      this.plot.drawingTransform(),
      this.host.store.interaction.drawingSnap,
    )
  }

  private redraw(): void {
    this.host.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
  }

  private create(tool: DrawingToolType, point: DrawingPoint): DrawingObject {
    const { store } = this.host
    const definition = tool === 'select' ? undefined : this.registry.get(tool)
    if (!definition) throw new Error(`Unsupported drawing tool: ${tool}`)

    const drawing = definition.createDefault({
      id: `draw_${Math.random().toString(36).slice(2, 10)}`,
      point,
      seriesId: store.seriesStore.getPrimarySeriesRef()?.id,
      meta: store.getStateRef().activeToolMeta ?? undefined,
    })

    // What the host remembers about this tool (the last colour, width and
    // style) goes before what the tool brings along.
    const defaults = store.drawingStyleDefaults[tool]
    if (defaults?.color !== undefined) drawing.color = defaults.color
    if (defaults?.lineWidth !== undefined) {
      drawing.lineWidth = defaults.lineWidth
    }
    if (defaults?.lineStyle !== undefined) {
      drawing.lineStyle = defaults.lineStyle
    }
    return drawing
  }

  private moved(
    drawing: DrawingObject,
    from: DrawingPoint,
    to: DrawingPoint,
  ): DrawingObject {
    const moved = this.registry
      .get(drawing.type)
      ?.onShift?.(drawing, to.ts - from.ts, to.price - from.price)
    return moved ? keepShape(drawing, moved, from, to, this.plot.bars) : drawing
  }

  private resized(
    drawing: DrawingObject,
    handleId: string,
    point: DrawingPoint,
  ): DrawingObject {
    return (
      this.registry
        .get(drawing.type)
        ?.onHandleResize?.(drawing, handleId, point) ?? drawing
    )
  }

  private finishDraft(id: string): void {
    const drawing = this.find(id)

    // A click with a brush that did not move leaves nothing to see.
    if (
      (drawing?.type === 'brush' || drawing?.type === 'highlighter') &&
      drawing.points.length < 2
    ) {
      this.host.store.removeDrawing(id)
      return
    }

    // The next measurement follows with the same tool.
    if (drawing?.type !== 'measure') this.putToolDown()

    if (drawing?.type === 'text') {
      // Once the drawing is where it belongs.
      queueMicrotask(() => {
        this.host
          .props()
          .onRequestTextInput?.(id, drawing.content ?? 'Text')
      })
    }
  }

  private finishPoints(): void {
    if (this.edit?.kind !== 'place points') return
    const drawing = this.find(this.edit.id)
    if (drawing) {
      this.dropGhostPoint(drawing)
      this.putToolDown()
    }
    this.letGo()
    this.redraw()
  }

  /** The point that followed the pointer and was never clicked. */
  private dropGhostPoint(drawing: DrawingObject): void {
    if (!('points' in drawing) || !Array.isArray(drawing.points)) return
    const { points } = drawing
    const expected = this.registry.get(drawing.type)?.pointCount ?? 2
    if (points.length <= (expected === 0 ? 2 : expected)) return
    this.host.store.patchDrawing(drawing.id, {
      points: points.slice(0, expected === 0 ? -1 : expected),
    } as Partial<DrawingObject>)
  }

  /** After one drawing, if the host wants its tools to be used once. */
  private putToolDown(): void {
    if (this.host.store.interaction.drawingToolMode !== 'single-use') return
    const { activeTool, onActiveToolChange } = this.host.props()
    // A host that says which tool is active hears about it and says so.
    if (activeTool === undefined) this.host.store.setActiveTool(null)
    onActiveToolChange?.(null)
  }
}
