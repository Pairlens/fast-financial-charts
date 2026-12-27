import { strokeLine, toMultiLinePoints } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const alligatorPresenter: IndicatorPresenter = (context) => {
  const { width } = context

  const lines = toMultiLinePoints(
    context.bars,
    context.values,
    context.viewport,
    width,
    ['jaw', 'teeth', 'lips'],
    context.priceToY,
  )

  // Jaw = blue, Teeth = red, Lips = green (standard Alligator colors)
  strokeLine(context.ctx, lines.get('jaw') ?? [], '#2196f3', 1.3)
  strokeLine(context.ctx, lines.get('teeth') ?? [], '#e91e63', 1.3)
  strokeLine(context.ctx, lines.get('lips') ?? [], '#4caf50', 1.3)
}
