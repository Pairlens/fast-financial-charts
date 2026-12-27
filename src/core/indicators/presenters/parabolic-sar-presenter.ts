import { forEachOnScreen } from './on-screen'
import { drawDots } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const parabolicSarPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme, indicator, priceToY } = context
  const { up, down } = theme.indicator.supertrend
  const single = up === 'line' ? indicator.color : null
  const rising: Array<ScreenPoint> = []
  const falling: Array<ScreenPoint> = []

  forEachOnScreen(context, (point, x) => {
    const value = Number(point.value)
    if (!Number.isFinite(value)) return
    const dots = Number(point.direction) === 1 ? rising : falling
    dots.push({ x, y: priceToY(value) })
  })

  drawDots(ctx, rising, single ?? up, 2)
  drawDots(ctx, falling, single ?? down, 2)
}
