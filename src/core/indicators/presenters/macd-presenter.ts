import { valueToY } from '../../data/scales'
import { forEachOnScreen, rangeOfValues } from './on-screen'
import { drawZeroLine, strokeLine } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const macdPresenter: IndicatorPresenter = (context) => {
  const { ctx, width, height, theme, indicator } = context
  const look = theme.indicator.macd

  const range = rangeOfValues(
    context.values,
    ['macd', 'signal', 'histogram'],
    { min: -1, max: 1 },
    { padding: 0.1 },
  )
  const macdLine: Array<ScreenPoint> = []
  const signalLine: Array<ScreenPoint> = []
  const zeroY = valueToY(0, range, height)

  ctx.save()

  forEachOnScreen(context, (point, x) => {
    const macd = Number(point.macd)
    const signal = Number(point.signal)
    const histogram = Number(point.histogram)

    if (Number.isFinite(histogram)) {
      const y = valueToY(histogram, range, height)
      ctx.fillStyle = histogram >= 0 ? look.histogramUp : look.histogramDown
      ctx.fillRect(
        x - 1,
        Math.min(y, zeroY),
        2,
        Math.max(1, Math.abs(zeroY - y)),
      )
    }
    if (Number.isFinite(macd)) {
      macdLine.push({ x, y: valueToY(macd, range, height) })
    }
    if (Number.isFinite(signal)) {
      signalLine.push({ x, y: valueToY(signal, range, height) })
    }
  })

  ctx.restore()

  drawZeroLine(ctx, range, width, height, look.zeroLine)
  strokeLine(ctx, macdLine, indicator.color, 1.5)
  strokeLine(ctx, signalLine, look.signal, 1.1)
}
