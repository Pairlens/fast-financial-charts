import { viewportSpan } from '../../data/viewport-slicer'
import { anchorIndexAt } from '../zoom-math'
import type { ChartHost } from '../chart-host'
import type { Plot } from '../plot'
import type { ViewportMotion } from '../viewport-motion'
import type { PagePlace } from './page-place'
import type { PointerInput } from './pointer-input'

/**
 * Two fingers. The anchor is the point in time that sat between them when the
 * pinch began; every move solves the window again so that it stays under the
 * (moving) middle. A pinch zooms about the fingers, and two that move together
 * drag the chart along. One finger alone is a pointer.
 */
export class TouchInput {
  private readonly touches = new Map<
    number,
    { clientX: number; clientY: number }
  >()

  private pinch: {
    startDistance: number
    startSpan: number
    anchorIndex: number
  } | null = null

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
    private readonly motion: ViewportMotion,
    private readonly pointer: PointerInput,
    private readonly place: PagePlace,
  ) {}

  readonly onStart = (event: TouchEvent): void => {
    this.motion.stop()
    this.follow(event)
    if (this.touches.size === 2) {
      event.preventDefault()
      this.beginPinch()
    }
  }

  readonly onMove = (event: TouchEvent): void => {
    this.follow(event)
    // Or the browser would scroll the page, and take the finger away.
    if (this.pointer.isDrawing && event.cancelable) event.preventDefault()
    const { pinch } = this
    if (this.touches.size !== 2 || !pinch) return
    event.preventDefault()
    if (this.host.store.interaction.handleScale?.pinch === false) return

    const { distance, ratio } = this.fingers()
    if (pinch.startDistance < 1 || distance < 1) return
    this.motion.zoomTo(
      pinch.startSpan * (pinch.startDistance / distance),
      pinch.anchorIndex,
      ratio,
    )
  }

  readonly onEnd = (event: TouchEvent): void => {
    for (const touch of event.changedTouches) {
      this.touches.delete(touch.identifier)
    }
    if (this.touches.size === 2) {
      // Three fingers down to two: start again with the pair that stays.
      this.beginPinch()
    } else {
      this.pinch = null
      this.pointer.isPinching = false
    }
  }

  private follow(event: TouchEvent): void {
    for (const { identifier, clientX, clientY } of event.changedTouches) {
      this.touches.set(identifier, { clientX, clientY })
    }
  }

  private beginPinch(): void {
    const { viewport } = this.host.store.getStateRef()
    const { distance, ratio } = this.fingers()
    this.pinch = {
      startDistance: distance,
      startSpan: viewportSpan(viewport),
      anchorIndex: anchorIndexAt(viewport, ratio),
    }
    // The first finger's pointer events already opened a pan; the pinch owns
    // the viewport from here, and its release must not fling it.
    this.pointer.yieldToPinch()
    this.motion.forgetSpeed()
  }

  /** How far apart they are, and where the middle is across the plot. */
  private fingers(): { distance: number; ratio: number } {
    const [a, b] = this.touches.values()
    const middle = this.place.onChart({
      clientX: (a.clientX + b.clientX) / 2,
      clientY: (a.clientY + b.clientY) / 2,
    })
    return {
      distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
      ratio: this.plot.ratioAt(middle.x),
    }
  }
}
