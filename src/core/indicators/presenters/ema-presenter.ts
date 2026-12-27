import { strokeLine, toLinePoints } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const emaPresenter: IndicatorPresenter = (context) => {
  const points = toLinePoints(
    context.bars,
    context.values,
    context.viewport,
    context.width,
    context.priceToY,
  )

  strokeLine(context.ctx, points, context.indicator.color, 1.5)
}
