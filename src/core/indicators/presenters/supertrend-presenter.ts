import { forEachOnScreen } from './on-screen'
import { drawTitleLabel, strokeColorSwitchingLine, strokeLine } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

type TrendPoint = ScreenPoint & { rising: boolean; color: string }

const runsOfOneSide = (points: Array<TrendPoint>): Array<Array<TrendPoint>> => {
  const runs: Array<Array<TrendPoint>> = []
  for (const point of points) {
    const run = runs[runs.length - 1]
    if (run && run[0].rising === point.rising) run.push(point)
    else runs.push([point])
  }
  return runs
}

export const supertrendPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme, indicator, priceToY } = context
  const { up, down } = theme.indicator.supertrend
  const points: Array<TrendPoint> = []

  forEachOnScreen(context, (point, x) => {
    const value = Number(point.value)
    if (!Number.isFinite(value)) return
    const rising = Number(point.direction) === 1
    points.push({
      x,
      y: priceToY(value),
      rising,
      color: rising ? up : down,
    })
  })

  if (up === 'line') {
    // One colour, broken where the line jumps to the other side of the price.
    for (const run of runsOfOneSide(points)) {
      strokeLine(ctx, run, indicator.color, 2)
    }
  } else {
    strokeColorSwitchingLine(ctx, points, 2)
  }

  const period = indicator.params.period ?? 10
  const mult = indicator.params.multiplier ?? 3
  drawTitleLabel(ctx, `ST(${period},${mult})`, indicator.color, theme)
}
