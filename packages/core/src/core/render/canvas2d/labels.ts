import type { ChartTheme } from '../../../types'

/** The face of words and dates: the time axis, the names of lines, markers. */
export const labelFont = (theme: ChartTheme, smaller = 0): string => {
  const size = (theme.fontSizeLabel ?? theme.fontSizeAxis - 1) - smaller
  return `${Math.max(8, size)}px ${theme.fontFamilyLabel ?? theme.fontFamilyMono}`
}

/** The box behind a label, with the corners the theme asks for. */
export const fillLabelBox = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  const radius = theme.layout.labelRadius ?? 0
  if (radius <= 0) {
    ctx.fillRect(x, y, width, height)
    return
  }
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
  ctx.fill()
}

export const priceTagHeight = (theme: ChartTheme): number =>
  theme.layout.labelHeight ?? 16

type PriceText = {
  text: string
  /** The middle of the text. */
  y: number
  /** Where the price axis starts, and how wide it is. */
  axisX: number
  axisWidth: number
  ink: string
}

/** A price on the axis. */
export const drawPriceText = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  { text, y, axisX, axisWidth, ink }: PriceText,
): void => {
  ctx.fillStyle = ink
  ctx.font = `${theme.fontSizeAxis}px ${theme.fontFamilyMono}`
  ctx.textAlign = 'right'
  ctx.fillText(text, axisX + axisWidth - 6, y + 4)
}

/** A price on the axis, on a filled tag. */
export const drawPriceTag = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  { color, ...tag }: PriceText & { color: string },
): void => {
  const height = priceTagHeight(theme)
  ctx.fillStyle = color
  fillLabelBox(
    ctx,
    theme,
    tag.axisX + 1,
    tag.y - height / 2,
    tag.axisWidth - 2,
    height,
  )
  drawPriceText(ctx, theme, tag)
}

/** The name of a price line as a solid tag on the line, against the axis. */
export const drawTitleChip = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  chip: { text: string; right: number; y: number; color: string; ink: string },
): void => {
  ctx.font = `600 ${labelFont(theme)}`
  const width = ctx.measureText(chip.text).width + 16
  const left = chip.right - width - 3
  ctx.fillStyle = chip.color
  ctx.beginPath()
  ctx.roundRect(left, chip.y - 12, width, 24, [8, 8, 8, 2])
  ctx.fill()
  ctx.fillStyle = chip.ink
  ctx.textAlign = 'left'
  ctx.fillText(chip.text, left + 8, chip.y + 4)
}
