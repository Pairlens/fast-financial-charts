import { computePriceRange, valueToY } from '../../data/scales'
import { getVisibleBars } from '../../data/viewport-slicer'
import type { IndicatorPresenter } from '../../../types'

/**
 * A chart always says where a price is. Somebody who calls a presenter without
 * one, for a small picture of an indicator, did not have to up to 2.2 and still
 * does not: then the lows and highs on screen make the scale.
 */
export const withPriceScale =
  (presenter: IndicatorPresenter): IndicatorPresenter =>
  (context) => {
    const given = context.priceToY as typeof context.priceToY | undefined
    if (given) return presenter(context)

    const { bars, viewport, height } = context
    const range = computePriceRange(getVisibleBars(bars, viewport))
    presenter({
      ...context,
      priceToY: (price) => valueToY(price, range, height),
    })
  }
