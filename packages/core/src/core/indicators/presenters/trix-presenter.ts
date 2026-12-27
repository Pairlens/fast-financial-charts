import { valueToY } from '../../data/scales'
import { rangeOfValues } from './on-screen'
import {
  drawTitleLabel,
  drawZeroLine,
  strokeLine,
  toMultiLinePoints,
} from './utils'
import type { IndicatorPresenter } from '../../../types'

export const trixPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, height, theme, indicator } = context

  const range = rangeOfValues(
    context.values,
    ['value', 'signal'],
    { min: -1, max: 1 },
  )

  const lines = toMultiLinePoints(
    context.bars,
    context.values,
    context.viewport,
    width,
    ['value', 'signal'],
    (value) => valueToY(value, range, height),
  )

  drawZeroLine(ctx, range, width, height, theme.indicator.oscillator.zeroLine)

  const period = indicator.params.period ?? 15
  drawTitleLabel(ctx, `TRIX(${period})`, indicator.color, theme)

  strokeLine(ctx, lines.get('value') ?? [], indicator.color, 1.5)
  strokeLine(ctx, lines.get('signal') ?? [], theme.indicator.macd.signal, 1.1)
}
