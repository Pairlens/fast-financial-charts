import { valueToY } from '../../data/scales'
import { rangeOfValues } from './on-screen'
import {
  drawGuideLines,
  drawTitleLabel,
  strokeLine,
  toLinePoints,
} from './utils'
import type { IndicatorPresenter } from '../../../types'

export const massIndexPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, height, theme, indicator } = context

  const range = rangeOfValues(context.values, ['value'], { min: 20, max: 30 })

  const points = toLinePoints(
    context.bars,
    context.values,
    context.viewport,
    width,
    (value) => valueToY(value, range, height),
  )

  drawGuideLines(
    ctx,
    [26.5, 27],
    range,
    width,
    height,
    theme.indicator.stochastic.guide,
    theme,
  )
  drawTitleLabel(
    ctx,
    `MI(${indicator.params.sumPeriod ?? 25})`,
    indicator.color,
    theme,
  )

  strokeLine(ctx, points, indicator.color, 1.5)
}
