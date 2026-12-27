import { findBarIndexByTs } from '../../data/binary-search'
import { fillBetweenLines, strokeLine } from './utils'
import type { IndicatorPresenter } from '../../../types'
import { isIndexVisible } from '../../data/viewport-slicer'

export const createBandPresenter = (_label: string): IndicatorPresenter => {
  return (context) => {
    const total = Math.max(
      1,
      context.viewport.endIndex - context.viewport.startIndex + 1,
    )

    const upper: Array<{ x: number; y: number }> = []
    const middle: Array<{ x: number; y: number }> = []
    const lower: Array<{ x: number; y: number }> = []

    for (const point of context.values) {
      const index = findBarIndexByTs(context.bars, point.ts)
      if (
        !isIndexVisible(context.viewport, index)
      ) {
        continue
      }

      const x =
        ((index - context.viewport.startIndex + 0.5) / total) * context.width
      const upperVal = Number(point.upper)
      const middleVal = Number(point.middle)
      const lowerVal = Number(point.lower)

      if (
        Number.isFinite(upperVal) &&
        Number.isFinite(middleVal) &&
        Number.isFinite(lowerVal)
      ) {
        upper.push({ x, y: context.priceToY(upperVal) })
        middle.push({ x, y: context.priceToY(middleVal) })
        lower.push({ x, y: context.priceToY(lowerVal) })
      }
    }

    fillBetweenLines(context.ctx, upper, lower, `${context.indicator.color}22`)
    strokeLine(context.ctx, upper, context.indicator.color, 1)
    strokeLine(context.ctx, middle, context.indicator.color, 1.5)
    strokeLine(context.ctx, lower, context.indicator.color, 1)
  }
}

export const donchianPresenter = createBandPresenter('DC')
export const keltnerPresenter = createBandPresenter('KC')
export const priceChannelPresenter = createBandPresenter('PC')
export const fiftyTwoWeekPresenter = createBandPresenter('52W')
