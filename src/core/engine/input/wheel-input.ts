import { viewportSpan } from '../../data/viewport-slicer'
import { classifyWheel, normalizeWheelDelta } from '../zoom-math'
import type { ChartHost } from '../chart-host'
import type { Plot } from '../plot'
import type { ViewportMotion } from '../viewport-motion'
import type { PagePlace } from './page-place'

/**
 * Wheel input, normalised and classified in `zoom-math.ts`:
 *
 * - plain wheel zooms time, proportional to the delta and capped at one notch,
 *   so a trackpad tick is a fraction of a mouse notch rather than a full one;
 * - a horizontal delta (two-finger swipe) or Shift+wheel pans;
 * - Ctrl+wheel is a trackpad pinch (browsers synthesise it as one) and zooms
 *   time about the fingers, never the price axis;
 * - the price axis scales only with the cursor over its gutter, or with
 *   Alt/Option (or Cmd) held, anchored at the price under the cursor.
 */
export const createWheelInput =
  (host: ChartHost, plot: Plot, motion: ViewportMotion, place: PagePlace) =>
  (event: WheelEvent): void => {
    const { wheelZoom, handleScale, handleScroll } = host.store.interaction
    const canZoom = wheelZoom && handleScale?.mouseWheel !== false
    const canPan = handleScroll?.mouseWheel !== false
    if (!canZoom && !canPan) return

    const { x, y } = place.onChart(event)
    const gesture = classifyWheel({
      delta: normalizeWheelDelta(event),
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      overPriceAxis: plot.isOnPriceAxis(x),
    })
    if (gesture.kind === 'none') return
    if (gesture.kind === 'pan' ? !canPan : !canZoom) return
    event.preventDefault()

    if (gesture.kind === 'pan') {
      motion.stop()
      // Pixels to bars at the current bar spacing: the chart moves with the
      // fingers 1:1.
      const { viewport } = host.store.getStateRef()
      motion.shiftBy(gesture.pixels / (plot.width / viewportSpan(viewport)))
    } else if (gesture.kind === 'zoom-price') {
      motion.stop()
      // The price under the cursor stays where it is.
      plot.zoomPrices(
        plot.draggedRange ?? plot.projection.range,
        Math.exp(gesture.logRange),
        1 - y / plot.height,
      )
    } else {
      motion.zoomBy(gesture.logSpan, plot.ratioAt(x), gesture.discrete)
    }
  }
