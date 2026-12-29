import { isOnPlot } from '../../data/price-projection'
import { fade } from '../color'
import { paintPriceMarks, paintTimeMarks } from './axis-marks'
import {
  drawPriceTag,
  drawTitleChip,
  labelFont,
  priceTagHeight,
} from './labels'
import {
  computeTimeAxisTicks,
  createTextMeasurer,
  timeAxisFont,
} from './time-ticks'
import type { AxisMarks } from './axis-marks'
import type { TimeAxisTick } from './time-ticks'
import type { PriceProjection } from '../../data/price-projection'
import type {
  ChartBar,
  ChartTheme,
  ChartViewport,
  PriceLine,
  WatermarkConfig,
} from '../../../types'
import type {
  PriceScaleConfig,
  PriceScaleMode,
  TimeTickType,
} from '../../../types/viewport'

type TextOverlayPassInput = {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  bars: Array<ChartBar>
  viewport: ChartViewport
  /** Where a price is, from the price pass of the same frame. */
  projection: PriceProjection
  theme: ChartTheme
  lastClose?: number | null
  /** Last bar for determining price direction (close vs open) */
  lastBar?: ChartBar | null
  pricePrecision?: number
  priceScale?: PriceScaleConfig
  tickMarkFormatter?: (time: number, tickType: TimeTickType) => string
  priceLines?: Array<PriceLine>
  /** Best bid/ask quote lines (TradingView "Bid and Ask" style). */
  quoteLines?: { bid: number; ask: number } | null
  watermark?: WatermarkConfig
  /** Custom price formatter from localization config */
  priceFormatter?: (price: number) => string
  /** BCP 47 locale from localization config (month names on the time axis) */
  locale?: string
  /**
   * Pre-planned time-axis ticks. The engine computes these once per frame and
   * shares them with the grid pass so gridlines and labels land on the same
   * bars; passed alone, this pass plans its own.
   */
  timeTicks?: Array<TimeAxisTick>
  /** What the drawings have on the axes. */
  marks?: AxisMarks
}

/** The number of a price axis, written the way the host wants it. */
export const formatPrice = (
  price: number,
  precision: number,
  mode?: PriceScaleMode,
  customFormatter?: (price: number) => string,
): string => {
  if (customFormatter) {
    return customFormatter(price)
  }
  if (mode === 'percentage') {
    return `${price >= 0 ? '+' : ''}${price.toFixed(2)}%`
  }
  if (mode === 'indexedTo100') {
    return price.toFixed(2)
  }
  return price.toFixed(precision)
}

export const renderTextOverlayPass = (input: TextOverlayPassInput): void => {
  const { ctx, width, height, bars, viewport, projection, theme } = input
  const precision = input.pricePrecision ?? 2
  const mode = projection.mode
  const customPriceFmt = input.priceFormatter
  const ps = input.priceScale
  const priceAxisVisible = ps?.visible !== false
  const priceAxisWidth = priceAxisVisible
    ? Math.max(ps?.minimumWidth ?? 0, theme.layout.priceAxisWidth)
    : 0
  const timeAxisHeight = theme.layout.timeAxisHeight
  const gridRows = theme.layout.gridRows

  const chartWidth = Math.max(1, width - priceAxisWidth)
  const chartHeight = projection.height
  const tagInk = theme.axisLabelText ?? theme.axisBackground

  /** Whether a price is on the plot. A line at any other price is not drawn. */
  const isVisible = (price: number): boolean =>
    isOnPlot(projection.toY(price), projection)

  /**
   * Where the tag of a price is. One that is off the plot keeps it at the edge
   * it left through.
   */
  const tagY = (price: number): number => {
    const y = projection.toY(price)
    const edge = priceTagHeight(theme) / 2
    return isVisible(price)
      ? y
      : Math.max(edge, Math.min(chartHeight - edge, y))
  }

  /** A filled tag on the price axis, at the height of its price. */
  const drawAxisLabel = (price: number, color: string, ink: string): void => {
    drawPriceTag(ctx, theme, {
      text: formatPrice(
        projection.toScale(price),
        precision,
        mode,
        customPriceFmt,
      ),
      y: tagY(price),
      axisX: chartWidth,
      axisWidth: priceAxisWidth,
      color,
      ink,
    })
  }

  const quotes = input.quoteLines
    ? [
        { price: input.quoteLines.ask, color: theme.downCandle },
        { price: input.quoteLines.bid, color: theme.upCandle },
      ]
    : []
  const priceLines = (input.priceLines ?? []).filter((line) =>
    isVisible(line.price),
  )

  ctx.save()

  // ── Watermark (behind everything) ──

  if (input.watermark?.visible !== false && input.watermark?.text) {
    const wm = input.watermark
    const wmFontSize = wm.fontSize ?? 48
    const wmFontFamily = wm.fontFamily ?? theme.fontFamilyMono
    const wmFontWeight = wm.fontWeight ?? 'bold'
    ctx.fillStyle = wm.color ?? fade(theme.axisText, 0.09)
    ctx.font = `${wmFontWeight} ${wmFontSize}px ${wmFontFamily}`

    let wmX: number
    if (wm.horzAlign === 'left') {
      ctx.textAlign = 'left'
      wmX = 16
    } else if (wm.horzAlign === 'right') {
      ctx.textAlign = 'right'
      wmX = chartWidth - 16
    } else {
      ctx.textAlign = 'center'
      wmX = chartWidth / 2
    }

    let wmY: number
    if (wm.vertAlign === 'top') {
      wmY = wmFontSize + 16
    } else if (wm.vertAlign === 'bottom') {
      wmY = chartHeight - 16
    } else {
      wmY = chartHeight / 2 + wmFontSize / 3
    }

    // Split by newlines for multi-line watermarks
    const lines = (wm.text ?? '').split('\n')
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], wmX, wmY + i * (wmFontSize * 1.2))
    }
  }

  // Grid lines are rendered on a dedicated grid canvas (z-index 5)
  // behind the WebGL canvas (z-index 10). See grid-pass.ts.

  // ── Last close price line ──

  // Determine direction color for the last bar (like TradingView's current price line)
  const lastBarDir = input.lastBar
    ? input.lastBar.close >= input.lastBar.open
      ? 'up'
      : 'down'
    : 'up'
  const lastCloseColor = lastBarDir === 'up' ? theme.upCandle : theme.downCandle

  const lastClose = input.lastClose ?? null

  if (lastClose !== null && isVisible(lastClose)) {
    const y = projection.toY(lastClose)
    ctx.strokeStyle = fade(lastCloseColor, 0.53)
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(chartWidth, y)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // ── Bid/ask quote lines (TradingView "Bid and Ask" style) ──
  //
  // Thin dotted lines at the best quotes: ask in the down color, bid in the
  // up color (matching the terminal's bid/ask readout). Axis labels are drawn
  // later, after the axis background fill, so they stay visible.

  for (const { price, color } of quotes) {
    if (!isVisible(price)) continue
    const y = projection.toY(price)
    ctx.strokeStyle = fade(color, 0.67)
    ctx.lineWidth = 1
    ctx.setLineDash([2, 2])
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(chartWidth, y)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // ── Series price lines ──

  for (const priceLine of priceLines) {
    const y = projection.toY(priceLine.price)

    ctx.strokeStyle = priceLine.color
    ctx.lineWidth = priceLine.lineWidth ?? 1
    if (priceLine.lineStyle === 'dashed') {
      ctx.setLineDash([5, 3])
    } else if (priceLine.lineStyle === 'dotted') {
      ctx.setLineDash([2, 2])
    } else {
      ctx.setLineDash([])
    }
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(chartWidth, y)
    ctx.stroke()
    ctx.setLineDash([])

    // Title label
    if (priceLine.title && priceLine.titleChip) {
      drawTitleChip(ctx, theme, {
        text: priceLine.title,
        right: chartWidth,
        y,
        color: priceLine.color,
        ink: tagInk,
      })
    } else if (priceLine.title) {
      ctx.fillStyle = priceLine.color
      ctx.font = labelFont(theme)
      ctx.textAlign = 'left'
      ctx.fillText(priceLine.title, 4, y - 4)
    }
  }

  // ── Axis backgrounds ──

  ctx.fillStyle = theme.axisBackground
  if (priceAxisVisible) {
    ctx.fillRect(chartWidth, 0, priceAxisWidth, height)
  }
  ctx.fillRect(0, chartHeight, chartWidth, timeAxisHeight)

  // Price axis border (vertical separator between chart and price axis)
  if (priceAxisVisible && ps?.borderVisible !== false) {
    ctx.strokeStyle = ps?.borderColor ?? theme.grid
    ctx.beginPath()
    ctx.moveTo(chartWidth, 0)
    ctx.lineTo(chartWidth, chartHeight)
    ctx.stroke()
  }

  // Time axis border (horizontal separator between chart and time axis)
  if (theme.layout.gridColumns > 0) {
    ctx.strokeStyle = theme.grid
    ctx.beginPath()
    ctx.moveTo(0, chartHeight)
    ctx.lineTo(chartWidth, chartHeight)
    ctx.stroke()
  }

  // ── Price axis labels ──

  const taggedLines = priceLines.filter(
    (line) => line.axisLabelVisible !== false,
  )
  const fixedTags = [
    ...taggedLines.map(({ price }) => price),
    ...quotes.map(({ price }) => price),
    ...(lastClose === null ? [] : [lastClose]),
  ].map(tagY)
  const taken = fixedTags.slice()
  if (priceAxisVisible && input.marks) {
    taken.push(
      ...paintPriceMarks(ctx, theme, {
        marks: input.marks,
        fixed: fixedTags,
        axisX: chartWidth,
        axisWidth: priceAxisWidth,
        height: chartHeight,
      }),
    )
  }

  if (priceAxisVisible && ps?.ticksVisible !== false) {
    ctx.fillStyle = theme.axisText
    ctx.font = `${theme.fontSizeAxis}px ${theme.fontFamilyMono}`
    ctx.textAlign = 'right'

    // None at the very top and bottom, where half of it would be cut off.
    const reach = priceTagHeight(theme) / 2 + theme.fontSizeAxis / 2
    for (let tick = 1; tick < gridRows; tick += 1) {
      const ratio = tick / gridRows
      const y = ratio * chartHeight
      // Half of it would look out from under a tag.
      if (taken.some((tag) => Math.abs(tag - y) < reach)) continue
      ctx.fillText(
        formatPrice(projection.scaleAt(y), precision, mode, customPriceFmt),
        width - 6,
        y + 3,
      )
    }
  }

  // ── Labels on the price axis ──
  //
  // Drawn after the axis background, which would paint over them. The last
  // close comes last so its tag wins when they overlap.

  if (priceAxisVisible) {
    for (const priceLine of taggedLines) {
      drawAxisLabel(priceLine.price, priceLine.color, tagInk)
    }
    for (const quote of quotes) {
      drawAxisLabel(quote.price, quote.color, tagInk)
    }
    if (lastClose !== null) {
      drawAxisLabel(lastClose, lastCloseColor, theme.axisLabelText ?? '#ffffff')
    }
  }

  // ── Time axis labels ──
  //
  // Ticks are planned on calendar boundaries and measured before they are
  // drawn (see time-ticks.ts), so labels never collide no matter how narrow
  // the chart gets or how long the visible range is.

  const axisFont = timeAxisFont(theme)
  const ticks =
    input.timeTicks ??
    computeTimeAxisTicks({
      bars,
      viewport,
      chartWidth,
      measureText: createTextMeasurer(ctx, axisFont),
      tickMarkFormatter: input.tickMarkFormatter,
      locale: input.locale,
    })

  const spans = input.marks
    ? paintTimeMarks(ctx, theme, {
        marks: input.marks,
        width: chartWidth,
        top: chartHeight,
        height: timeAxisHeight,
      })
    : []

  ctx.fillStyle = theme.axisText
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = axisFont

  const labelY = chartHeight + timeAxisHeight / 2
  for (const tick of ticks) {
    const half = spans.length > 0 ? ctx.measureText(tick.label).width / 2 : 0
    const isUnderTag = spans.some(
      ({ left, right }) =>
        tick.labelX + half > left - 6 && tick.labelX - half < right + 6,
    )
    if (isUnderTag) continue
    ctx.fillText(tick.label, tick.labelX, labelY)
  }
  ctx.textBaseline = 'alphabetic'

  // Crosshair price/time labels are rendered in ui-overlay-pass because it updates
  // on DirtyFlags.UI for every pointer move (text-overlay-pass does not).

  ctx.restore()
}
