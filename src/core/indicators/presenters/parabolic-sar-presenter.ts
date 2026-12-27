import { findBarIndexByTs } from '../../data/binary-search'
import { drawDots } from './utils'
import type { IndicatorPresenter } from '../../../types'
import { isIndexVisible } from '../../data/viewport-slicer'

export const parabolicSarPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, theme } = context
  const total = Math.max(
    1,
    context.viewport.endIndex - context.viewport.startIndex + 1,
  )

  const bullPoints: Array<{ x: number; y: number }> = []
  const bearPoints: Array<{ x: number; y: number }> = []

  for (const point of context.values) {
    const index = findBarIndexByTs(context.bars, point.ts)
    if (
      !isIndexVisible(context.viewport, index)
    ) {
      continue
    }

    const value = Number(point.value)
    if (!Number.isFinite(value)) {
      continue
    }

    const x = ((index - context.viewport.startIndex + 0.5) / total) * width
    const y = context.priceToY(value)

    if (Number(point.direction) === 1) {
      bullPoints.push({ x, y })
    } else {
      bearPoints.push({ x, y })
    }
  }

  drawDots(ctx, bullPoints, theme.indicator.supertrend.up, 2)
  drawDots(ctx, bearPoints, theme.indicator.supertrend.down, 2)
}
