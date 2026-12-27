import type { ChartTheme } from '../../../types'
import type { TimeAxisTick } from './time-ticks'

type GridPassInput = {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  theme: ChartTheme
  /**
   * Effective price-axis width (theme width, widened by `minimumWidth`, or 0
   * when the axis is hidden). Defaults to the theme value.
   */
  priceAxisWidth?: number
  /**
   * Time-axis ticks from the overlay pass. Vertical lines are drawn at these
   * bars so every gridline has a label under it; without them the pass falls
   * back to evenly-spaced columns (empty chart, standalone use).
   */
  timeTicks?: Array<TimeAxisTick>
  /** Draws on the background, before the lines. */
  behindLines?: () => void
}

/**
 * Renders the background fill and grid lines on a dedicated canvas layer
 * that sits BEHIND the WebGL price data (z-index 5 vs WebGL z-index 10).
 *
 * This ensures gridlines appear behind candles/bars/lines, matching
 * the TradingView rendering order.
 */
export const renderGridPass = (input: GridPassInput): void => {
  const { ctx, width, height, theme } = input
  const priceAxisWidth = input.priceAxisWidth ?? theme.layout.priceAxisWidth
  const timeAxisHeight = theme.layout.timeAxisHeight
  const gridRows = theme.layout.gridRows
  const gridColumns = theme.layout.gridColumns

  const chartWidth = Math.max(1, width - priceAxisWidth)
  const chartHeight = Math.max(1, height - timeAxisHeight)

  ctx.clearRect(0, 0, width, height)

  // Base background (covers entire canvas including axis areas)
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, width, height)

  input.behindLines?.()

  // Grid lines (chart area only, not axis areas)
  ctx.strokeStyle = theme.grid
  ctx.lineWidth = 1

  // Between the edges: a line along the top or the bottom is a border.
  for (let row = 1; row < gridRows; row += 1) {
    const y = (row / gridRows) * chartHeight
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(chartWidth, y)
    ctx.stroke()
  }

  if (gridColumns === 0) return

  const ticks = input.timeTicks
  if (ticks && ticks.length > 0) {
    for (const tick of ticks) {
      // Snap to the pixel grid: a half-pixel line renders as a 2px smear.
      const x = Math.round(tick.x) + 0.5
      if (x < 0 || x > chartWidth) continue
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, chartHeight)
      ctx.stroke()
    }
    return
  }

  for (let column = 0; column <= gridColumns; column += 1) {
    const x = (column / gridColumns) * chartWidth
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, chartHeight)
    ctx.stroke()
  }
}
