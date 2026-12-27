import { valueToY } from '../../data/scales'
import type { IndicatorPresenter } from '../../../types'
import { viewportSpan, visibleBarRange } from '../../data/viewport-slicer'

export const volumePresenter: IndicatorPresenter = (context) => {
  const { ctx, bars, viewport, width, height, theme } = context
  const { start, end } = visibleBarRange(viewport, bars.length)
  if (end < start) return

  let max = 1
  for (let index = start; index <= end; index += 1) {
    if (bars[index].volume > max) max = bars[index].volume
  }
  const range = { min: 0, max }
  const widthPerBar = width / viewportSpan(viewport)
  const { up, down } = theme.indicator.volume

  ctx.save()

  // Each one stands under its candle, also with empty room on the right.
  for (let index = start; index <= end; index += 1) {
    const bar = bars[index]
    const y = valueToY(bar.volume, range, height)
    ctx.fillStyle = bar.close >= bar.open ? up : down
    ctx.fillRect(
      (index - viewport.startIndex) * widthPerBar,
      y,
      Math.max(1, widthPerBar - 1),
      height - y,
    )
  }

  ctx.restore()
}
