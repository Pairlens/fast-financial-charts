/** Draws one thing by itself. `what` names it in the console if it throws. */
export type DrawApart = (
  ctx: CanvasRenderingContext2D,
  what: string,
  draw: () => void,
) => void

/** No dash pattern starts here, so it tells our own saved state from others. */
const MARK = 987_654.5

/** More states than this nobody leaves open. */
const MOST_STATES = 64

/**
 * Keeps what comes from outside apart from the rest of the chart: an indicator,
 * a drawing, a primitive or a series of the host. What it does to the canvas
 * ends with it, and when it throws, the others are drawn all the same. The
 * console hears of each fault once, not sixty times a second.
 */
export const createDrawApart = (): DrawApart => {
  const reported = new Set<string>()

  return (ctx, what, draw) => {
    const dashOffset = ctx.lineDashOffset
    ctx.lineDashOffset = MARK
    ctx.save()
    ctx.lineDashOffset = dashOffset
    try {
      draw()
    } catch (error) {
      if (!reported.has(what)) {
        reported.add(what)
        console.error(`[charts] ${what} could not be drawn:`, error)
      }
    }
    // Whoever threw may have left states of its own open. Back to ours.
    let states = 0
    do {
      ctx.restore()
      states += 1
    } while (ctx.lineDashOffset !== MARK && states < MOST_STATES)
    ctx.lineDashOffset = dashOffset
  }
}
