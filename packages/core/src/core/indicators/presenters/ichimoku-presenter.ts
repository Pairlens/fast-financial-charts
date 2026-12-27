import { fillBetweenLines, strokeLine, toMultiLinePoints } from './utils'
import type { ScreenPoint } from './utils'
import type { IndicatorPresenter } from '../../../types'

export const ichimokuPresenter: IndicatorPresenter = (context) => {
  const { ctx, theme } = context
  const ico = theme.indicator.ichimoku

  const lines = toMultiLinePoints(
    context.bars,
    context.values,
    context.viewport,
    context.width,
    ['tenkan', 'kijun', 'senkouA', 'senkouB', 'chikou'],
    context.priceToY,
  )
  const tenkan = lines.get('tenkan') ?? []
  const kijun = lines.get('kijun') ?? []
  const senkouA = lines.get('senkouA') ?? []
  const senkouB = lines.get('senkouB') ?? []
  const chikou = lines.get('chikou') ?? []

  // Cloud fill (dual color based on which span is on top)
  if (senkouA.length > 1 && senkouB.length > 1) {
    const bullSegA: Array<ScreenPoint> = []
    const bullSegB: Array<ScreenPoint> = []
    const bearSegA: Array<ScreenPoint> = []
    const bearSegB: Array<ScreenPoint> = []

    // Higher on the screen is a higher price, except on an inverted scale.
    const inverted = context.priceToY(2) > context.priceToY(1)

    for (let i = 0; i < Math.min(senkouA.length, senkouB.length); i += 1) {
      if (senkouA[i].y <= senkouB[i].y !== inverted) {
        bullSegA.push(senkouA[i])
        bullSegB.push(senkouB[i])
        if (bearSegA.length > 1) {
          fillBetweenLines(ctx, bearSegA, bearSegB, ico.cloudBearish)
        }
        bearSegA.length = 0
        bearSegB.length = 0
      } else {
        bearSegA.push(senkouA[i])
        bearSegB.push(senkouB[i])
        if (bullSegA.length > 1) {
          fillBetweenLines(ctx, bullSegA, bullSegB, ico.cloudBullish)
        }
        bullSegA.length = 0
        bullSegB.length = 0
      }
    }
    if (bullSegA.length > 1) {
      fillBetweenLines(ctx, bullSegA, bullSegB, ico.cloudBullish)
    }
    if (bearSegA.length > 1) {
      fillBetweenLines(ctx, bearSegA, bearSegB, ico.cloudBearish)
    }
  }

  strokeLine(ctx, tenkan, ico.tenkan, 1.3)
  strokeLine(ctx, kijun, ico.kijun, 1.3)
  strokeLine(ctx, senkouA, ico.senkouA, 1)
  strokeLine(ctx, senkouB, ico.senkouB, 1)
  strokeLine(ctx, chikou, ico.chikou, 1)
}
