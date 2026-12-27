import { findBarIndexByTs } from '../../data/binary-search'
import { isOnPlot } from '../../data/price-projection'
import { fade } from '../color'
import { drawPriceTag, fillLabelBox, labelFont } from './labels'
import type { PriceProjection } from '../../data/price-projection'
import type {
  ChartBar,
  ChartTheme,
  ChartViewport,
  CrosshairConfig,
  DrawingObject,
} from '../../../types'
import type { PriceScaleMode, TimeTickType } from '../../../types/viewport'
import { barIndexAtRatio, visibleBarRange } from '../../data/viewport-slicer'

type UiOverlayPassInput = {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  bars: Array<ChartBar>
  viewport: ChartViewport
  /** Where a price is, from the price pass of the last drawn frame. */
  projection: PriceProjection
  theme: ChartTheme
  crosshair: { x: number; y: number; visible: boolean }
  hoveredDrawing: DrawingObject | null
  /** Decimal places of a price, as on the axis. */
  pricePrecision?: number
  crosshairConfig?: CrosshairConfig
  priceFormatter?: (price: number) => string
  /** Series color used for the datapoint indicator dot */
  seriesColor?: string
  /** Time axis height in pixels (needed for time label placement) */
  timeAxisHeight?: number
  /** Price axis width in pixels */
  priceAxisWidth?: number
  /** Custom time formatter */
  tickMarkFormatter?: (time: number, tickType: TimeTickType) => string
  /** Simple time formatter from localization config */
  timeFormatter?: (time: number) => string
}

const toDash = (style?: 'solid' | 'dashed' | 'dotted'): Array<number> => {
  if (style === 'dotted') return [2, 2]
  if (style === 'solid') return []
  return [4, 4] // default: dashed
}

const getTickType = (spanMs: number): TimeTickType => {
  if (spanMs > 365 * 24 * 60 * 60 * 1000) return 'year'
  if (spanMs > 30 * 24 * 60 * 60 * 1000) return 'month'
  if (spanMs > 24 * 60 * 60 * 1000) return 'day'
  return 'time'
}

const formatCrosshairTime = (
  bar: ChartBar,
  spanMs: number,
  customFormatter?: (time: number, tickType: TimeTickType) => string,
  simpleFormatter?: (time: number) => string,
): string => {
  if (customFormatter) return customFormatter(bar.ts, getTickType(spanMs))
  if (simpleFormatter) return simpleFormatter(bar.ts)

  const date = new Date(bar.ts)

  if (spanMs > 30 * 24 * 60 * 60 * 1000) {
    return `${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')}`
  }
  if (spanMs > 3 * 24 * 60 * 60 * 1000) {
    return `${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')} ${date.getHours().toString().padStart(2, '0')}:00`
  }
  if (spanMs > 6 * 60 * 60 * 1000) {
    const day = date.toLocaleDateString(undefined, { weekday: 'short' })
    return `${day} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
  }
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

const formatCrosshairPrice = (
  price: number,
  mode: PriceScaleMode,
  precision: number,
  customFormatter?: (price: number) => string,
): string => {
  if (customFormatter) return customFormatter(price)
  if (mode === 'percentage')
    return `${price >= 0 ? '+' : ''}${price.toFixed(2)}%`
  if (mode === 'indexedTo100') return price.toFixed(2)
  return price.toFixed(precision)
}

export const renderUiOverlayPass = (input: UiOverlayPassInput): void => {
  const { projection } = input
  input.ctx.clearRect(0, 0, input.width, input.height)

  if (!input.crosshair.visible) {
    return
  }

  const vertLine = input.crosshairConfig?.vertLine
  const horzLine = input.crosshairConfig?.horzLine

  input.ctx.save()

  // ── Vertical crosshair line ──
  if (vertLine?.visible !== false) {
    input.ctx.strokeStyle = vertLine?.color ?? fade(input.theme.crosshair, 0.4)
    input.ctx.lineWidth = vertLine?.width ?? 1
    input.ctx.setLineDash(toDash(vertLine?.style))
    input.ctx.beginPath()
    input.ctx.moveTo(input.crosshair.x, 0)
    input.ctx.lineTo(input.crosshair.x, input.height)
    input.ctx.stroke()
  }

  // ── Horizontal crosshair line ──
  if (horzLine?.visible !== false) {
    input.ctx.strokeStyle = horzLine?.color ?? fade(input.theme.crosshair, 0.4)
    input.ctx.lineWidth = horzLine?.width ?? 1
    input.ctx.setLineDash(toDash(horzLine?.style))
    input.ctx.beginPath()
    input.ctx.moveTo(0, input.crosshair.y)
    input.ctx.lineTo(input.width, input.crosshair.y)
    input.ctx.stroke()
  }

  input.ctx.setLineDash([])

  const timeAxisH = input.timeAxisHeight ?? 22
  const priceAxisW = input.priceAxisWidth ?? 74
  const chartWidth = Math.max(1, input.width - priceAxisW)
  const chartHeight = projection.height

  const total = Math.max(
    1,
    input.viewport.endIndex - input.viewport.startIndex + 1,
  )
  // Resolve against the plot width, not the canvas width — the series is drawn
  // in plot space, so dividing by the full canvas would report a bar to the
  // left of the one actually under the cursor.
  const ratio = Math.max(0, Math.min(1, input.crosshair.x / chartWidth))
  const index = barIndexAtRatio(input.viewport, ratio, input.bars.length)
  const bar = input.bars[index]
  const visible = visibleBarRange(input.viewport, input.bars.length)

  // ── Horizontal line price label (at live crosshair Y) ──

  if (
    priceAxisW > 0 &&
    horzLine?.labelVisible !== false &&
    input.crosshair.y >= 0 &&
    input.crosshair.y <= chartHeight
  ) {
    drawPriceTag(input.ctx, input.theme, {
      text: formatCrosshairPrice(
        projection.scaleAt(input.crosshair.y),
        projection.mode,
        input.pricePrecision ?? 2,
        input.priceFormatter,
      ),
      y: input.crosshair.y,
      axisX: chartWidth,
      axisWidth: priceAxisW,
      color: horzLine?.labelBackgroundColor ?? fade(input.theme.crosshair, 0.8),
      ink: input.theme.hudText,
    })
  }

  // ── Datapoint indicator dot ──
  if (bar && input.crosshair.x >= 0 && input.crosshair.x <= chartWidth) {
    const dotY = projection.toY(bar.close)
    if (isOnPlot(dotY, projection)) {
      const dotColor = input.seriesColor ?? '#4aa8ff'
      input.ctx.beginPath()
      input.ctx.arc(input.crosshair.x, dotY, 4, 0, Math.PI * 2)
      input.ctx.fillStyle = dotColor
      input.ctx.fill()
      input.ctx.strokeStyle = input.theme.background
      input.ctx.lineWidth = 1.5
      input.ctx.stroke()
    }
  }

  // ── X-axis time label ──
  if (bar && input.crosshair.x >= 0 && input.crosshair.x <= chartWidth) {
    const firstBar = input.bars[visible.start]
    const lastBarVis = input.bars[visible.end]
    const spanMs =
      firstBar && lastBarVis ? Math.abs(lastBarVis.ts - firstBar.ts) : 0

    const label = formatCrosshairTime(
      bar,
      spanMs,
      input.tickMarkFormatter,
      input.timeFormatter,
    )
    input.ctx.font = labelFont(input.theme)
    const labelWidth = input.ctx.measureText(label).width + 12
    input.ctx.fillStyle = fade(input.theme.crosshair, 0.8)
    fillLabelBox(
      input.ctx,
      input.theme,
      input.crosshair.x - labelWidth / 2,
      chartHeight + 1,
      labelWidth,
      timeAxisH - 2,
    )
    input.ctx.fillStyle = input.theme.hudText
    input.ctx.textAlign = 'center'
    input.ctx.textBaseline = 'middle'
    input.ctx.fillText(label, input.crosshair.x, chartHeight + timeAxisH / 2)
    input.ctx.textBaseline = 'alphabetic'
  }

  if (input.hoveredDrawing) {
    const pointAnchor =
      input.hoveredDrawing.type === 'line' ||
      input.hoveredDrawing.type === 'rectangle' ||
      input.hoveredDrawing.type === 'circle'
        ? input.hoveredDrawing.points[0]
        : null

    const anchorTs =
      input.hoveredDrawing.type === 'hline'
        ? input.bars[visible.end]?.ts
        : input.hoveredDrawing.type === 'vline'
          ? input.hoveredDrawing.ts
          : pointAnchor?.ts

    const anchorPrice =
      input.hoveredDrawing.type === 'hline'
        ? input.hoveredDrawing.price
        : input.hoveredDrawing.type === 'vline'
          ? input.bars[visible.end]?.close
          : pointAnchor?.price

    const safeTs = anchorTs ?? 0
    const safePrice = anchorPrice ?? 0
    const anchorIndex = findBarIndexByTs(input.bars, safeTs)

    const x =
      ((anchorIndex - input.viewport.startIndex + 0.5) / total) * chartWidth
    // The tag stays on the plot when the drawing's anchor is above or below it.
    const y = Math.max(16, Math.min(chartHeight, projection.toY(safePrice)))

    input.ctx.fillStyle = input.theme.hudBg
    input.ctx.fillRect(x + 6, y - 16, 72, 14)
    input.ctx.fillStyle = input.theme.hudText
    input.ctx.font = `${input.theme.fontSizeHud}px ${input.theme.fontFamilyLabel ?? input.theme.fontFamilyMono}`
    input.ctx.textAlign = 'left'
    input.ctx.fillText(input.hoveredDrawing.type.toUpperCase(), x + 9, y - 6)
  }

  input.ctx.restore()
}
