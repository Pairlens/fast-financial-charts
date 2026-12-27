import { findBarIndexByTs } from '../../data/binary-search'
import { strokeLine } from './utils'
import type { IndicatorPresenter } from '../../../types'
import { isIndexVisible } from '../../data/viewport-slicer'

export const bollingerPresenter: IndicatorPresenter = (context) => {
  const total = Math.max(
    1,
    context.viewport.endIndex - context.viewport.startIndex + 1,
  )

  const upper: Array<{ x: number; y: number }> = []
  const middle: Array<{ x: number; y: number }> = []
  const lower: Array<{ x: number; y: number }> = []

  for (const point of context.values) {
    const index = findBarIndexByTs(context.bars, point.ts)
    if (
      !isIndexVisible(context.viewport, index)
    ) {
      continue
    }

    const x =
      ((index - context.viewport.startIndex + 0.5) / total) * context.width
    const upperValue = Number(point.upper)
    const middleValue = Number(point.middle)
    const lowerValue = Number(point.lower)

    if (
      Number.isFinite(upperValue) &&
      Number.isFinite(middleValue) &&
      Number.isFinite(lowerValue)
    ) {
      upper.push({ x, y: context.priceToY(upperValue) })
      middle.push({ x, y: context.priceToY(middleValue) })
      lower.push({ x, y: context.priceToY(lowerValue) })
    }
  }

  if (upper.length > 1 && lower.length > 1) {
    context.ctx.save()
    context.ctx.fillStyle = `${context.indicator.color}22`
    context.ctx.beginPath()
    upper.forEach((point, index) => {
      if (index === 0) {
        context.ctx.moveTo(point.x, point.y)
      } else {
        context.ctx.lineTo(point.x, point.y)
      }
    })

    for (let index = lower.length - 1; index >= 0; index -= 1) {
      const point = lower[index]
      context.ctx.lineTo(point.x, point.y)
    }

    context.ctx.closePath()
    context.ctx.fill()
    context.ctx.restore()
  }

  strokeLine(context.ctx, upper, context.indicator.color, 1)
  strokeLine(context.ctx, middle, context.indicator.color, 1.5)
  strokeLine(context.ctx, lower, context.indicator.color, 1)
}
