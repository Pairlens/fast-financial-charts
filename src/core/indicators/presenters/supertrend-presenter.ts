import { forEachOnScreen } from './on-screen'
import { drawTitleLabel, strokeColorSwitchingLine } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const supertrendPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme, indicator, priceToY } = context
  const { up, down } = theme.indicator.supertrend
  const points: Array<ScreenPoint & { color: string }> = []

  forEachOnScreen(context, (point, x) => {
    const value = Number(point.value)
    if (!Number.isFinite(value)) return
    points.push({
      x,
      y: priceToY(value),
      color: Number(point.direction) === 1 ? up : down,
    })
  })

  strokeColorSwitchingLine(ctx, points, 2)

  const period = indicator.params.period ?? 10
  const mult = indicator.params.multiplier ?? 3
  drawTitleLabel(ctx, `ST(${period},${mult})`, indicator.color, theme)
}
