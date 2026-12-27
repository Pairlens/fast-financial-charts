import { valueToY } from '../../data/scales'
import { forEachOnScreen, rangeOfValues } from './on-screen'
import { drawTitleLabel, drawZeroLine } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const awesomeOscillatorPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, height, theme, indicator } = context

  const range = rangeOfValues(context.values, ['value'], { min: -1, max: 1 })
  const zeroY = valueToY(0, range, height)

  ctx.save()

  let previous = 0
  forEachOnScreen(context, (point, x) => {
    const value = Number(point.value)
    if (!Number.isFinite(value)) return

    const y = valueToY(value, range, height)
    ctx.fillStyle = value >= previous ? theme.upCandle : theme.downCandle
    ctx.fillRect(
      x - 1.5,
      Math.min(y, zeroY),
      3,
      Math.max(1, Math.abs(zeroY - y)),
    )
    previous = value
  })

  ctx.restore()

  drawZeroLine(ctx, range, width, height, theme.indicator.oscillator.zeroLine)
  drawTitleLabel(ctx, 'AO', indicator.color, theme)
}
