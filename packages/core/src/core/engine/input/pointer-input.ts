import { betweenTimes, timeAtSlot } from '../../data/time-axis'
import { viewportSpan } from '../../data/viewport-slicer'
import { DirtyFlags } from '../dirty-flags'
import { AXIS_DRAG_GAIN } from '../zoom-math'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartViewport,
  DrawingObject,
  NumericRange,
} from '../../../types'
import type { CustomSeriesBar } from '../../../types/custom-series'
import type { CustomSeriesStore } from '../../custom-series/store'
import type { ChartHost } from '../chart-host'
import type { HeldKeys } from '../drawing-aim'
import type { DrawingEditor, DrawingPick } from '../drawing-editor'
import type { PaneManager } from '../pane-manager'
import type { Plot } from '../plot'
import type { ViewportMotion } from '../viewport-motion'
import type { PagePlace } from './page-place'

/** This close to the edge of the panes takes hold of it, in pixels. */
const PANE_EDGE_REACH = 6

const DOUBLE_CLICK_MS = 350

/** Factor of the price range per pixel dragged along its axis. */
const PRICE_DRAG_GAIN = 0.01

/** What the pointer drags. Drawings are the business of the editor. */
type Drag =
  | { kind: 'chart'; startX: number; viewport: ChartViewport }
  | { kind: 'price axis'; startY: number; range: NumericRange }
  | { kind: 'time axis'; startX: number; viewport: ChartViewport }
  | { kind: 'pane edge' }

export type PointerInputParts = {
  host: ChartHost
  plot: Plot
  motion: ViewportMotion
  editor: DrawingEditor
  panes: PaneManager
  customSeries: CustomSeriesStore
  canvas: HTMLElement
  place: PagePlace
  /** The panes below the chart got another height. */
  onPanesResized: () => void
}

const isLeftClick = (event: PointerEvent): boolean => event.button === 0

/** A finger hides what it is on, so it need not be as exact. */
const reachOf = ({ pointerType }: PointerEvent): number =>
  pointerType === 'touch' ? 2 : 1

const keysOf = (event: PointerEvent | KeyboardEvent): HeldKeys => ({
  shift: event.shiftKey,
  alt: event.altKey,
})

const cursorFor = (
  picked: DrawingPick | null,
  hasTool: boolean,
  isHolding: boolean,
): string => {
  if (hasTool) return 'crosshair'
  if (!picked) return ''
  const { drawing, handle } = picked
  if (handle?.moves === 'price') return 'ns-resize'
  if (handle?.moves === 'time') return 'ew-resize'
  if (isHolding) return 'grabbing'
  if (handle) return 'grab'
  return drawing.locked ? 'pointer' : 'move'
}

/** A hand is never quite still while it clicks. */
const isSameSpot = (x: number, y: number, toX: number, toY: number): boolean =>
  Math.abs(x - toX) < 8 && Math.abs(y - toY) < 8

/** The mouse, a pen, or one finger. */
export class PointerInput {
  crosshair = { x: 0, y: 0, visible: false }

  /** Two fingers have the chart. One of them alone does not drag it then. */
  isPinching = false

  private drag: Drag | null = null

  /** The press that is going on. Once it has moved it is a drag. */
  private press: {
    x: number
    y: number
    moved: boolean
    /** It went to the tool in hand. */
    isDrawing: boolean
  } | null = null

  private lastClick = { x: 0, y: 0, time: 0 }

  constructor(private readonly parts: PointerInputParts) {}

  /** It makes a drawing now, or has hold of one. */
  get isDrawing(): boolean {
    return this.press?.isDrawing === true || this.parts.editor.held !== null
  }

  readonly onMove = (event: PointerEvent): void => {
    const { host, plot, editor, place } = this.parts
    // The other finger of a pinch.
    if (event.isPrimary === false) return
    const { x, y: pointerY } = place.onChart(event)
    if (this.press && !isSameSpot(x, pointerY, this.press.x, this.press.y)) {
      this.press.moved = true
    }

    const mode = host.options().crosshairConfig?.mode ?? 'normal'
    const visible = mode !== 'hidden' && plot.contains(x, pointerY)
    const isOnAxis = this.drag !== null && this.drag.kind !== 'chart'

    if (editor.maker.hasTool && !isOnAxis && !this.isPinching) {
      // The crosshair stands where the point would go.
      const { maker } = editor
      if (this.isOnPlot(x, pointerY)) {
        this.crosshair = {
          ...maker.aim(x, pointerY, keysOf(event)),
          visible,
        }
      } else {
        maker.lookAway()
        this.crosshair = { x, y: pointerY, visible }
      }
      this.tellWhatIsAt(x, pointerY, null)
      this.showCursor(null)
      return
    }

    const y = mode === 'magnet' ? this.snapToClose(x, pointerY) : pointerY
    this.crosshair = { x, y, visible }

    if (this.dragTo(x, pointerY)) return
    if (editor.dragTo(x, pointerY, keysOf(event))) {
      this.showCursor(editor.held)
      return
    }
    const picked = this.drag ? null : editor.pick(x, y, reachOf(event))
    editor.hover(picked)
    this.showCursor(picked)
    this.tellWhatIsAt(x, y, picked?.drawing ?? null)
  }

  readonly onDown = (event: PointerEvent): void => {
    if (!isLeftClick(event) || event.isPrimary === false) return
    const { host, editor } = this.parts
    this.hold(event.pointerId)

    const { x, y } = this.parts.place.onChart(event)
    this.press = { x, y, moved: false, isDrawing: false }

    this.drag = this.axisOrEdgeAt(x, y)
    if (this.drag) return

    if (editor.maker.hasTool) {
      this.press.isDrawing = true
      editor.maker.down(x, y, keysOf(event))
      return
    }

    const picked = editor.pick(x, y, reachOf(event))
    if (picked) {
      editor.grab(picked, x, y)
      this.showCursor(picked)
      return
    }

    editor.select(null)
    const { viewport } = host.store.getStateRef()
    this.drag = { kind: 'chart', startX: x, viewport }
  }

  readonly onUp = (event: PointerEvent): void => {
    if (event.isPrimary === false) return
    const { plot, editor, motion } = this.parts
    const now = performance.now()
    const { x, y } = this.parts.place.onChart(event)
    const { press } = this
    // The right button has its own event, and a drag is no click.
    const isClick = isLeftClick(event) && plot.contains(x, y) && !press?.moved
    this.press = null

    if (press?.isDrawing) {
      if (isClick) this.tellOfClick(x, y)
      // The next click is the first of its own.
      this.lastClick.time = 0
      editor.maker.up(x, y, keysOf(event))
      return
    }
    if (isClick) this.click(x, y, now)

    if (this.drag) {
      if (this.drag.kind === 'chart') motion.letGo(now)
      this.drag = null
    } else {
      editor.letGo()
    }
  }

  readonly onLeave = (event?: PointerEvent): void => {
    if (event?.isPrimary === false) return
    this.crosshair.visible = false
    this.drag = null
    this.press = null
    const { editor, host } = this.parts
    editor.maker.leave()
    editor.letGo()
    editor.hover(null)
    host.markDirty(DirtyFlags.UI)
  }

  /** Shift or Alt went down or up. */
  readonly onKeys = (event: KeyboardEvent): void => {
    const aimed = this.parts.editor.maker.changeKeys(keysOf(event))
    if (aimed) this.crosshair = { ...this.crosshair, ...aimed }
  }

  readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault()
    const { host, plot, editor, place } = this.parts
    const { x, y } = place.onChart(event)
    const payload: ChartContextMenuPayload = {
      x,
      y,
      clientX: event.clientX,
      clientY: event.clientY,
      nearestBar: plot.barAt(x),
      nearestDrawing: editor.pick(x, y)?.drawing ?? null,
      selectedDrawingId: host.store.getStateRef().selectedDrawingId,
    }
    host.store.emitEvent({ type: 'contextmenu', payload })
  }

  /** Two fingers take over from the one that dragged the chart. */
  yieldToPinch(): void {
    if (this.drag?.kind === 'chart') this.drag = null
    this.press = null
    this.parts.editor.maker.forgetPress()
    this.isPinching = true
  }

  /** Escape: whatever was in hand is not any more. False if nothing was. */
  cancel(): boolean {
    this.drag = null
    this.press = null
    const wasUsed = this.parts.editor.cancel()
    this.showCursor(null)
    return wasUsed
  }

  private showCursor(picked: DrawingPick | null): void {
    const { canvas, editor } = this.parts
    const { hasTool } = editor.maker
    canvas.style.cursor = cursorFor(picked, hasTool, editor.isHolding)
  }

  /** Not on an axis, nor on the panes below. */
  private isOnPlot(x: number, y: number): boolean {
    const { plot } = this.parts
    return this.press?.isDrawing || (x < plot.width && y < plot.height)
  }

  /**
   * Keep hearing this pointer until it is let go, also where it leaves the
   * chart: a drag to the edge goes on there.
   */
  private hold(pointerId: number): void {
    try {
      this.parts.canvas.setPointerCapture(pointerId)
    } catch {
      // An event made by a script has no pointer to hold.
    }
  }

  /** The close of the bar at an x. */
  private snapToClose(x: number, y: number): number {
    const { plot } = this.parts
    // There is no close yet in the time to come.
    const close = plot.bars.at(plot.slotAt(x))?.close
    const closeY = close === undefined ? null : plot.priceToY(close)
    return closeY === null ? y : Math.max(0, Math.min(plot.height, closeY))
  }

  private axisOrEdgeAt(x: number, y: number): Drag | null {
    const { host, plot, panes } = this.parts
    const { indicators, viewport } = host.store.getStateRef()

    const hasPanes =
      panes.getPaneCount() > 0 ||
      indicators.some((item) => item.visible && item.pane === 'separate')
    if (hasPanes && Math.abs(y - plot.layout.mainHeight) <= PANE_EDGE_REACH) {
      return { kind: 'pane edge' }
    }
    if (plot.isOnPriceAxis(x)) {
      return { kind: 'price axis', startY: y, range: plot.projection.range }
    }
    if (plot.isOnTimeAxis(x, y)) {
      return { kind: 'time axis', startX: x, viewport: { ...viewport } }
    }
    return null
  }

  /** True if the move is dealt with. */
  private dragTo(x: number, y: number): boolean {
    const { drag } = this
    if (!drag) return false
    const { host, plot, motion, panes } = this.parts
    const { dragPan, handleScroll, handleScale } = host.store.interaction

    if (drag.kind === 'chart') {
      if (
        dragPan &&
        handleScroll?.pressedMouseMove !== false &&
        !this.isPinching
      ) {
        motion.drag(drag.viewport, drag.startX, x)
      }
      // The crosshair goes along, and there is another bar under it.
      return false
    }

    if (drag.kind === 'pane edge') {
      const { height } = plot.layout
      panes.setUserPanesRatio((height - y) / Math.max(1, height))
      this.parts.onPanesResized()
      return true
    }

    if (handleScale?.axisPressedMouseMove === false) return false

    if (drag.kind === 'price axis') {
      const factor = Math.exp((y - drag.startY) * PRICE_DRAG_GAIN)
      plot.zoomPrices(drag.range, factor, 0.5)
      return true
    }

    // Drag left to zoom out, right to zoom in, anchored at the right edge the
    // way TradingView scales its time axis.
    motion.zoomTo(
      viewportSpan(drag.viewport) *
        Math.exp((drag.startX - x) * AXIS_DRAG_GAIN),
      drag.viewport.endIndex + 1,
      1,
    )
    return true
  }

  /** Tells what the pointer is on. */
  private tellWhatIsAt(
    x: number,
    y: number,
    hoveredDrawing: DrawingObject | null,
  ): void {
    const { host, plot } = this.parts
    const hoveredBar = plot.barAt(x)
    host.store.setHoveredBar(hoveredBar?.ts ?? null)

    const payload: ChartHudPayload = {
      hoveredBar,
      hoveredDrawing,
      ...this.customBarAt(x),
    }
    host.store.emitEvent({ type: 'hover', payload })
    host.store.emitEvent({ type: 'hudUpdate', payload })

    const params = plot.describe(x, y)
    host.store.emitEvent({ type: 'crosshairMove', payload: params })
    host.options().onCrosshairMove?.(params)

    host.markDirty(DirtyFlags.UI)
  }

  /**
   * The first custom series with a bar in the slot at an x, which can be after
   * the last candle.
   */
  private customBarAt(
    x: number,
  ): Pick<ChartHudPayload, 'hoveredCustomBar' | 'hoveredCustomSeriesId'> {
    const { plot, customSeries } = this.parts
    if (plot.bars.length > 0) {
      const slot = plot.slotAt(x)
      const from = timeAtSlot(plot.bars, slot)
      const to = timeAtSlot(plot.bars, slot + 1)
      for (const series of customSeries.visible()) {
        const bars = series.computedBars
        const bar = bars[betweenTimes(bars, from, from).start] as
          | CustomSeriesBar
          | undefined
        if (bar && (bar.ts === from || bar.ts < to)) {
          return { hoveredCustomBar: bar, hoveredCustomSeriesId: series.id }
        }
      }
    }
    return { hoveredCustomBar: null, hoveredCustomSeriesId: null }
  }

  private tellOfClick(x: number, y: number): void {
    const { host, plot } = this.parts
    const params = plot.describe(x, y)
    host.store.emitEvent({ type: 'click', payload: params })
    host.options().onClick?.(params)
  }

  /** Tells the host about a click, or that it was the second of a double one. */
  private click(x: number, y: number, now: number): void {
    const { host, plot } = this.parts
    const { lastClick } = this
    const isDoubleClick =
      now - lastClick.time < DOUBLE_CLICK_MS &&
      isSameSpot(x, y, lastClick.x, lastClick.y)

    if (isDoubleClick) {
      const params = plot.describe(x, y)
      host.store.emitEvent({ type: 'dblclick', payload: params })
      host.options().onDblClick?.(params)
      this.doubleClick(x, y)
    } else {
      this.tellOfClick(x, y)
    }
    this.lastClick = { x, y, time: now }
  }

  private doubleClick(x: number, y: number): void {
    const { host, plot, motion, editor } = this.parts
    const drawing = editor.pick(x, y)?.drawing
    const resetsAxes =
      host.store.interaction.handleScale?.axisDoubleClickReset !== false

    if (resetsAxes && plot.isOnPriceAxis(x)) {
      plot.fitPrices()
    } else if (resetsAxes && plot.isOnTimeAxis(x, y)) {
      motion.reset()
    } else if (drawing) {
      // What somebody means is the drawing, also when it has no words.
      editor.askForWords(drawing)
    } else {
      host.store.scrollToLatest()
    }
  }
}
