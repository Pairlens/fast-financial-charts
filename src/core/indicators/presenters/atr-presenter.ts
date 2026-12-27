import { valueToY } from '../../data/scales'
import { rangeOfValues } from './on-screen'
import { strokeLine, toLinePoints } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const atrPresenter: IndicatorPresenter = (context) => {
  const range = rangeOfValues(context.values, ['value'], { min: 0, max: 1 })
  const points = toLinePoints(
    context.bars,
    context.values,
    context.viewport,
    context.width,
    (value) => valueToY(value, range, context.height),
  )

  strokeLine(context.ctx, points, context.indicator.color, 1.3)
}
