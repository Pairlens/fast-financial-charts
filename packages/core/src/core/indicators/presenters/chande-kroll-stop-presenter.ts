import { drawTitleLabel, strokeLine, toMultiLinePoints } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const chandeKrollStopPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, theme, indicator } = context

  const lines = toMultiLinePoints(
    context.bars,
    context.values,
    context.viewport,
    width,
    ['stopLong', 'stopShort'],
    context.priceToY,
  )

  drawTitleLabel(ctx, 'CKS', indicator.color, theme)

  strokeLine(ctx, lines.get('stopLong') ?? [], theme.upCandle, 1.2)
  strokeLine(ctx, lines.get('stopShort') ?? [], theme.downCandle, 1.2)
}
