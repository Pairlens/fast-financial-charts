import { fade } from '../color'
import {
  drawPriceTag,
  drawPriceText,
  fillLabelBox,
  labelFont,
  priceTagHeight,
} from './labels'
import type { ChartTheme } from '../../../types'

/** A tag on an axis for something on the plot. */
export type AxisTag = {
  /** Where on the axis it is, in pixels from the top or from the left. */
  at: number
  text: string
  fill: string
  /** What is written on the fill. */
  ink: string
  /** The colour where the fill is seen on the background. */
  line: string
  /** Words without a fill: for where something ends, not where it is. */
  isSoft?: boolean
  /** One that is only shown, and not there yet. */
  isGhost?: boolean
}

/** What the drawings have on the two axes. */
export type AxisMarks = {
  prices: Array<AxisTag>
  times: Array<AxisTag>
  /** How far the selected drawing reaches. */
  reach: {
    color: string
    top: number
    bottom: number
    left: number
    right: number
  } | null
}

/** Pushing one tag away can push it into the next. */
const ROUNDS = 30

/** From this far on a tag needs a line back to its price. */
const MOVED = 3

/**
 * Where tags go so that none covers another. Those in `fixed` stay where they
 * are and the others make room, half the way each.
 */
export const spreadTags = (
  places: Array<number>,
  fixed: Array<number>,
  gap: number,
  length: number,
): Array<number> => {
  const items = [
    ...places.map((at, index) => ({ at, index })),
    ...fixed.map((at) => ({ at, index: -1 })),
  ].sort((a, b) => a.at - b.at)

  for (let round = 0; round < ROUNDS; round += 1) {
    let isSettled = true
    for (let i = 1; i < items.length; i += 1) {
      const a = items[i - 1]
      const b = items[i]
      const missing = gap - (b.at - a.at)
      const isStuck = a.index === -1 && b.index === -1
      if (missing <= 0.1 || isStuck) continue
      isSettled = false
      if (b.index === -1) a.at -= missing
      else if (a.index === -1) b.at += missing
      else {
        a.at -= missing / 2
        b.at += missing / 2
      }
    }
    // Back onto the axis, and what was there makes room with the next round.
    for (const item of items) {
      if (item.index === -1) continue
      const inside = Math.max(gap / 2, Math.min(length - gap / 2, item.at))
      if (Math.abs(inside - item.at) > 0.1) isSettled = false
      item.at = inside
    }
    if (isSettled) break
  }

  const spread = places.slice()
  for (const { at, index } of items) {
    if (index !== -1) spread[index] = at
  }
  return spread
}

type PriceMarksInput = {
  marks: AxisMarks
  /** Tags that are there already and stay: the last price, price lines. */
  fixed: Array<number>
  axisX: number
  axisWidth: number
  height: number
}

/** The tags of the drawings on the price axis. Answers with where they are. */
export const paintPriceMarks = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  { marks, fixed, axisX, axisWidth, height }: PriceMarksInput,
): Array<number> => {
  const { prices, reach } = marks
  if (reach) {
    ctx.fillStyle = fade(reach.color, 0.14)
    ctx.fillRect(
      axisX,
      reach.top,
      axisWidth,
      Math.max(2, reach.bottom - reach.top),
    )
  }
  const places = spreadTags(
    prices.map(({ at }) => at),
    fixed,
    priceTagHeight(theme) + 1,
    height,
  )
  prices.forEach((tag, index) => {
    const y = places[index]
    ctx.globalAlpha = tag.isGhost ? 0.55 : 1
    if (Math.abs(y - tag.at) > MOVED && !tag.isSoft) {
      ctx.strokeStyle = tag.line
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(axisX - 5, tag.at)
      ctx.lineTo(axisX + 3, y)
      ctx.stroke()
    }
    const place = { text: tag.text, y, axisX, axisWidth }
    if (tag.isSoft) drawPriceText(ctx, theme, { ...place, ink: tag.line })
    else drawPriceTag(ctx, theme, { ...place, color: tag.fill, ink: tag.ink })
  })
  ctx.globalAlpha = 1
  return places
}

type Span = { left: number; right: number }

/** The tags of the drawings on the time axis. Answers with the room they take. */
export const paintTimeMarks = (
  ctx: CanvasRenderingContext2D,
  theme: ChartTheme,
  {
    marks: { times, reach },
    width,
    top,
    height,
  }: { marks: AxisMarks; width: number; top: number; height: number },
): Array<Span> => {
  if (reach) {
    ctx.fillStyle = fade(reach.color, 0.14)
    ctx.fillRect(
      reach.left,
      top,
      Math.max(2, reach.right - reach.left),
      height,
    )
  }
  if (times.length === 0) return []

  ctx.font = labelFont(theme)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const widths = times.map(({ text }) => ctx.measureText(text).width + 14)
  const places = spreadTags(
    times.map(({ at }) => at),
    [],
    Math.max(...widths) + 3,
    width,
  )
  const spans = times.map((tag, index) => {
    const span = {
      left: places[index] - widths[index] / 2,
      right: places[index] + widths[index] / 2,
    }
    ctx.globalAlpha = tag.isGhost ? 0.55 : 1
    if (!tag.isSoft) {
      ctx.fillStyle = tag.fill
      fillLabelBox(ctx, theme, span.left, top + 1, widths[index], height - 2)
    }
    ctx.fillStyle = tag.isSoft ? tag.line : tag.ink
    ctx.fillText(tag.text, places[index], top + height / 2)
    return span
  })
  ctx.globalAlpha = 1
  ctx.textBaseline = 'alphabetic'
  return spans
}
