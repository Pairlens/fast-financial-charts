import { DRAWING_HANDLE_RADIUS } from '../../drawings/models'
import { toXFromTs, toYFromPrice } from '../../drawings/transforms'
import type { DrawApart } from './draw-apart'
import type { DrawingTransformContext } from '../../drawings/transforms'
import type { DrawingRegistry } from '../../drawings/registry'
import type {
  ChartBar,
  ChartTheme,
  ChartViewport,
  DrawingObject,
} from '../../../types'
import type { PriceProjection } from '../../data/price-projection'

type DrawingsPassInput = {
  ctx: CanvasRenderingContext2D
  /** Plot width, without the price axis. */
  width: number
  /** Width of the whole canvas: the tag of a price level is on the axis. */
  canvasWidth: number
  bars: Array<ChartBar>
  viewport: ChartViewport
  drawings: Array<DrawingObject>
  selectedDrawingId: string | null
  drawingRegistry: DrawingRegistry
  theme: ChartTheme
  /** Where a price is, from the price pass of the same frame. */
  projection: PriceProjection
  drawApart: DrawApart
}

export const renderDrawingsPass = (input: DrawingsPassInput): void => {
  const transform: DrawingTransformContext = {
    bars: input.bars,
    viewport: input.viewport,
    width: input.width,
    projection: input.projection,
  }
  const height = input.projection.height

  const toX = (ts: number) => toXFromTs(ts, transform)
  const toY = (price: number) => toYFromPrice(price, transform)

  // An anchor can be far outside the plot. What is drawn towards it stops at
  // the time axis.
  input.ctx.save()
  input.ctx.beginPath()
  input.ctx.rect(0, 0, input.canvasWidth, height)
  input.ctx.clip()

  for (const drawing of input.drawings) {
    if (!drawing.visible) {
      continue
    }

    const definition = input.drawingRegistry.get(drawing.type)
    if (!definition) {
      continue
    }

    input.drawApart(input.ctx, `Drawing ${drawing.type}`, () => {
      definition.render({
        ctx: input.ctx,
        drawing,
        width: input.width,
        height,
        bars: input.bars,
        toX,
        toY,
      })

      if (input.selectedDrawingId !== drawing.id) return

      input.ctx.fillStyle = input.theme.drawingHandle
      input.ctx.strokeStyle = input.theme.selection
      input.ctx.lineWidth = 1
      input.ctx.setLineDash([])
      for (const handle of definition.getHandles(drawing, toX, toY)) {
        input.ctx.beginPath()
        input.ctx.arc(handle.x, handle.y, DRAWING_HANDLE_RADIUS, 0, Math.PI * 2)
        input.ctx.fill()
        input.ctx.stroke()
      }
    })
  }

  input.ctx.restore()
}
