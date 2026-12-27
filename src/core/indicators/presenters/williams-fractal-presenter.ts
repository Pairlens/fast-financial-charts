import { findBarIndexByTs } from '../../data/binary-search'
import type { IndicatorPresenter } from '../../../types'
import { isIndexVisible } from '../../data/viewport-slicer'

export const williamsFractalPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, theme } = context
  const total = Math.max(
    1,
    context.viewport.endIndex - context.viewport.startIndex + 1,
  )

  ctx.save()
  const size = 4

  for (const point of context.values) {
    const index = findBarIndexByTs(context.bars, point.ts)
    if (
      !isIndexVisible(context.viewport, index)
    ) {
      continue
    }

    const x = ((index - context.viewport.startIndex + 0.5) / total) * width
    const upVal = Number(point.up)
    const downVal = Number(point.down)

    // Up fractal: triangle above the high
    if (Number.isFinite(upVal)) {
      const y = context.priceToY(upVal) - size - 2
      ctx.fillStyle = theme.downCandle
      ctx.beginPath()
      ctx.moveTo(x, y - size)
      ctx.lineTo(x - size, y + size)
      ctx.lineTo(x + size, y + size)
      ctx.closePath()
      ctx.fill()
    }

    // Down fractal: triangle below the low
    if (Number.isFinite(downVal)) {
      const y = context.priceToY(downVal) + size + 2
      ctx.fillStyle = theme.upCandle
      ctx.beginPath()
      ctx.moveTo(x, y + size)
      ctx.lineTo(x - size, y - size)
      ctx.lineTo(x + size, y - size)
      ctx.closePath()
      ctx.fill()
    }
  }

  ctx.restore()
}
