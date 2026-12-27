import { forEachOnScreen } from './on-screen'
import { drawDots } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const parabolicSarPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme, priceToY } = context
  const rising: Array<ScreenPoint> = []
  const falling: Array<ScreenPoint> = []

  forEachOnScreen(context, (point, x) => {
    const value = Number(point.value)
    if (!Number.isFinite(value)) return
    const dots = Number(point.direction) === 1 ? rising : falling
    dots.push({ x, y: priceToY(value) })
  })

  drawDots(ctx, rising, theme.indicator.supertrend.up, 2)
  drawDots(ctx, falling, theme.indicator.supertrend.down, 2)
}
