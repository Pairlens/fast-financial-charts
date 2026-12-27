import { valueToY } from '../../data/scales'
import { rangeOfValues } from './on-screen'
import {
  drawGuideLines,
  drawTitleLabel,
  strokeLine,
  toMultiLinePoints,
} from './utils'
import type { IndicatorPresenter } from '../../../types'

export const vortexPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, height, theme, indicator } = context

  const range = rangeOfValues(
    context.values,
    ['plus', 'minus'],
    { min: 0, max: 2 },
  )

  const lines = toMultiLinePoints(
    context.bars,
    context.values,
    context.viewport,
    width,
    ['plus', 'minus'],
    (value) => valueToY(value, range, height),
  )

  drawGuideLines(
    ctx,
    [1],
    range,
    width,
    height,
    theme.indicator.adx.guide,
    theme,
  )

  const period = indicator.params.period ?? 14
  drawTitleLabel(ctx, `VI(${period})`, indicator.color, theme)

  strokeLine(ctx, lines.get('plus') ?? [], theme.indicator.adx.plusDI, 1.5)
  strokeLine(ctx, lines.get('minus') ?? [], theme.indicator.adx.minusDI, 1.5)
}
