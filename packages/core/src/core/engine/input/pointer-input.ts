import { betweenTimes, timeAtSlot } from '../../data/time-axis'
import { viewportSpan } from '../../data/viewport-slicer'
import { DirtyFlags } from '../dirty-flags'
import { AXIS_DRAG_GAIN } from '../zoom-math'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartViewport,
  NumericRange,
} from '../../../types'
import type { CustomSeriesBar } from '../../../types/custom-series'
import type { CustomSeriesStore } from '../../custom-series/store'
import type { ChartHost } from '../chart-host'
import type { DrawingEditor } from '../drawing-editor'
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

/** A hand is never quite still while it clicks. */
const isSameSpot = (x: number, y: number, toX: number, toY: number): boolean =>
  Math.abs(x - toX) < 8 && Math.abs(y - toY) < 8

/** The mouse, a pen, or one finger. */
export class PointerInput {
  crosshair = { x: 0, y: 0, visible: false }

  hoveredDrawingId: string | null = null

  /** Two fingers have the chart. One of them alone does not drag it then. */
  isPinching = false

  private drag: Drag | null = null

  /** The press that is going on. Once it has moved it is a drag. */
  private press: { x: number; y: number; moved: boolean } | null = null

  private lastClick = { x: 0, y: 0, time: 0 }

  constructor(private readonly parts: PointerInputParts) {}

  readonly onMove = (event: PointerEvent): void => {
    const { host, plot, editor } = this.parts
    const { x, y: pointerY } = this.parts.place.onChart(event)
    if (this.press && !isSameSpot(x, pointerY, this.press.x, this.press.y)) {
      this.press.moved = true
    }

    const mode = host.options().crosshairConfig?.mode ?? 'normal'
    const y = mode === 'magnet' ? this.snapToClose(x, pointerY) : pointerY
    this.crosshair = {
      x,
      y,
      visible: mode !== 'hidden' && plot.contains(x, y),
    }

    if (this.dragTo(x, pointerY) || editor.dragTo(x, y)) return
    this.hover(x, y)
  }

  readonly onDown = (event: PointerEvent): void => {
    if (!isLeftClick(event)) return
    const { host, editor } = this.parts
    this.hold(event.pointerId)

    const { x, y } = this.parts.place.onChart(event)
    this.press = { x, y, moved: false }

    this.drag = this.axisOrEdgeAt(x, y)
    if (this.drag) return

    if (editor.isPlacingPoints) {
      editor.placePoint(x, y)
      return
    }

    const { activeTool, viewport } = host.store.getStateRef()
    if (activeTool && activeTool !== 'select') {
      editor.start(activeTool, x, y)
      return
    }

    const hit = editor.pick(x, y)
    if (hit) {
      editor.grab(hit, x, y)
      return
    }

    host.store.setSelectedDrawingId(null)
    this.drag = { kind: 'chart', startX: x, viewport }
  }

  readonly onUp = (event: PointerEvent): void => {
    const { plot, editor, motion } = this.parts
    const now = performance.now()
    const { x, y } = this.parts.place.onChart(event)
    // The right button has its own event, and a drag is no click.
    const isClick =
      isLeftClick(event) && plot.contains(x, y) && !this.press?.moved
    this.press = null
    const isDoubleClick = isClick && this.click(x, y, now)

    if (this.drag) {
      if (this.drag.kind === 'chart') motion.letGo(now)
      this.drag = null
    } else {
      editor.release(isDoubleClick)
    }
  }

  readonly onLeave = (): void => {
    this.crosshair.visible = false
    this.drag = null
    // The next point of a drawing can wait until the pointer is back.
    if (!this.parts.editor.isPlacingPoints) this.parts.editor.letGo()
    this.parts.host.markDirty(DirtyFlags.UI)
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
    this.isPinching = true
  }

  /** Escape: whatever was in hand is not any more. */
  cancel(): void {
    this.drag = null
    this.parts.editor.cancel()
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

  /** The close of the bar at an x, unless somebody draws where they want. */
  private snapToClose(x: number, y: number): number {
    const { host, plot } = this.parts
    const { activeTool } = host.store.getStateRef()
    if (activeTool && activeTool !== 'select') return y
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
  private hover(x: number, y: number): void {
    const { host, plot, editor } = this.parts
    const hoveredDrawing = editor.pick(x, y)?.drawing ?? null
    this.hoveredDrawingId = hoveredDrawing?.id ?? null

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

  /** Tells the host about a click. True if it is the second of a double one. */
  private click(x: number, y: number, now: number): boolean {
    const { host, plot } = this.parts
    const { lastClick } = this
    const params = plot.describe(x, y)
    const isDoubleClick =
      now - lastClick.time < DOUBLE_CLICK_MS &&
      isSameSpot(x, y, lastClick.x, lastClick.y)

    if (isDoubleClick) {
      host.store.emitEvent({ type: 'dblclick', payload: params })
      host.options().onDblClick?.(params)
      this.doubleClick(x, y)
    } else {
      host.store.emitEvent({ type: 'click', payload: params })
      host.options().onClick?.(params)
    }
    this.lastClick = { x, y, time: now }
    return isDoubleClick
  }

  private doubleClick(x: number, y: number): void {
    const { host, plot, motion, editor } = this.parts
    // The second click of a double one ends a drawing of many points.
    const { isPlacingPoints } = editor
    const drawing = isPlacingPoints ? null : editor.pick(x, y)?.drawing
    const resetsAxes =
      host.store.interaction.handleScale?.axisDoubleClickReset !== false

    if (drawing?.type === 'text' || drawing?.type === 'callout') {
      host.options().onRequestTextInput?.(drawing.id, drawing.content ?? '')
    } else if (resetsAxes && plot.isOnPriceAxis(x)) {
      plot.fitPrices()
    } else if (resetsAxes && plot.isOnTimeAxis(x, y)) {
      motion.reset()
    } else if (!isPlacingPoints) {
      host.store.scrollToLatest()
    }
  }
}
