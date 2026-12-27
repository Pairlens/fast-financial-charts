import { slotAtTime } from '../../data/time-axis'
import { labelFont } from './labels'
import type {
  ChartBar,
  ChartTheme,
  ChartViewport,
  SeriesMarker,
} from '../../../types'
import type { PriceProjection } from '../../data/price-projection'
import { isIndexVisible } from '../../data/viewport-slicer'

export type MarkersPassInput = {
  ctx: CanvasRenderingContext2D
  width: number
  bars: Array<ChartBar>
  viewport: ChartViewport
  projection: PriceProjection
  theme: ChartTheme
  markers: Array<SeriesMarker>
  priceAxisWidth: number
}

const DEFAULT_MARKER_SIZE = 12
const MARKER_OFFSET = 8

/**
 * Render series markers (buy/sell signals, pattern markers, etc.)
 * on specific bars with configurable shape, color, and position.
 */
export const renderMarkersPass = (input: MarkersPassInput): void => {
  const {
    ctx,
    bars,
    viewport,
    projection,
    theme,
    markers,
    priceAxisWidth,
    width,
  } = input

  if (markers.length === 0 || bars.length === 0) {
    return
  }

  const chartWidth = Math.max(1, width - priceAxisWidth)
  const total = Math.max(1, viewport.endIndex - viewport.startIndex + 1)

  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, chartWidth, projection.height)
  ctx.clip()

  for (const marker of markers) {
    // The bar that holds the moment: a trade of 13:25 is on the 13:00 candle.
    const barIndex = slotAtTime(bars, marker.time)
    if (!isIndexVisible(viewport, barIndex)) {
      continue
    }

    const bar = bars[barIndex]
    if (!bar) {
      continue
    }

    const x = ((barIndex - viewport.startIndex + 0.5) / total) * chartWidth
    const size = marker.size ?? DEFAULT_MARKER_SIZE

    // Compute Y position based on marker.position
    let y: number
    if (marker.position === 'aboveBar' || marker.position === 'belowBar') {
      // Off the bar on its own side of the screen: on an inverted scale the
      // high is the lower end.
      const ends = [projection.toY(bar.high), projection.toY(bar.low)]
      y =
        marker.position === 'aboveBar'
          ? Math.min(...ends) - MARKER_OFFSET - size / 2
          : Math.max(...ends) + MARKER_OFFSET + size / 2
    } else {
      // inBar - use close price
      y = projection.toY(bar.close)
    }

    ctx.fillStyle = marker.color

    switch (marker.shape) {
      case 'circle':
        ctx.beginPath()
        ctx.arc(x, y, size / 2, 0, Math.PI * 2)
        ctx.fill()
        break

      case 'square':
        ctx.fillRect(x - size / 2, y - size / 2, size, size)
        break

      case 'arrowUp': {
        const half = size / 2
        ctx.beginPath()
        ctx.moveTo(x, y - half)
        ctx.lineTo(x + half, y + half)
        ctx.lineTo(x - half, y + half)
        ctx.closePath()
        ctx.fill()
        break
      }

      case 'arrowDown': {
        const half = size / 2
        ctx.beginPath()
        ctx.moveTo(x, y + half)
        ctx.lineTo(x + half, y - half)
        ctx.lineTo(x - half, y - half)
        ctx.closePath()
        ctx.fill()
        break
      }
    }

    // Text label below/above the shape
    if (marker.text) {
      ctx.fillStyle = marker.color
      ctx.font = labelFont(theme, 1)
      ctx.textAlign = 'center'
      const textY =
        marker.position === 'belowBar' ? y + size / 2 + 12 : y - size / 2 - 4
      ctx.fillText(marker.text, x, textY)
    }
  }

  ctx.restore()
}
