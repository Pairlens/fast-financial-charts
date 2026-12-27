import { forEachOnScreen } from './on-screen'
import { fade } from '../../render/color'
import { fillBetweenLines, strokeLine } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

/** An upper, a middle and a lower line, with the band between them filled. */
export const bandPresenter: IndicatorPresenter = (context) => {
  const { ctx, indicator, priceToY } = context
  const upper: Array<ScreenPoint> = []
  const middle: Array<ScreenPoint> = []
  const lower: Array<ScreenPoint> = []

  forEachOnScreen(context, (point, x) => {
    const top = Number(point.upper)
    const centre = Number(point.middle)
    const bottom = Number(point.lower)
    if (![top, centre, bottom].every(Number.isFinite)) return
    upper.push({ x, y: priceToY(top) })
    middle.push({ x, y: priceToY(centre) })
    lower.push({ x, y: priceToY(bottom) })
  })

  fillBetweenLines(ctx, upper, lower, fade(indicator.color, 0.13))
  strokeLine(ctx, upper, indicator.color, 1)
  strokeLine(ctx, middle, indicator.color, 1.5)
  strokeLine(ctx, lower, indicator.color, 1)
}
