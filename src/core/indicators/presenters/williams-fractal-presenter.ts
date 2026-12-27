import { forEachOnScreen } from './on-screen'
import type { IndicatorPresenter } from '../../../types'

export const williamsFractalPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme } = context

  ctx.save()
  const size = 4

  forEachOnScreen(context, (point, x) => {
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
  })

  ctx.restore()
}
