import { afterEach, describe, expect, spyOn, test } from 'bun:test'

import { createDrawApart } from '../core/render/canvas2d/draw-apart'

/** The part of a canvas that counts here: a stack of states. */
const makeContext = () => {
  let state = { lineDashOffset: 0, fillStyle: 'black' }
  const stack: Array<typeof state> = []
  return {
    get lineDashOffset() {
      return state.lineDashOffset
    },
    set lineDashOffset(value: number) {
      state.lineDashOffset = value
    },
    get fillStyle() {
      return state.fillStyle
    },
    set fillStyle(value: string) {
      state.fillStyle = value
    },
    save: () => {
      stack.push({ ...state })
    },
    restore: () => {
      state = stack.pop() ?? state
    },
    depth: () => stack.length,
  }
}

const complaints = spyOn(console, 'error').mockImplementation(() => undefined)
afterEach(() => complaints.mockClear())

describe('createDrawApart', () => {
  const draw = (
    ctx: ReturnType<typeof makeContext>,
    drawApart: ReturnType<typeof createDrawApart>,
    what: () => void,
  ) =>
    drawApart(ctx as unknown as CanvasRenderingContext2D, 'Indicator X', what)

  test('a fault stays with the one that has it', () => {
    const ctx = makeContext()
    const drawApart = createDrawApart()
    ctx.save()
    ctx.lineDashOffset = 3
    for (let frame = 0; frame < 5; frame += 1) {
      draw(ctx, drawApart, () => {
        expect(ctx.lineDashOffset).toBe(3)
        ctx.fillStyle = 'red'
        ctx.save()
        ctx.save()
        throw new Error('no')
      })
    }

    expect(ctx.depth()).toBe(1)
    expect(ctx.fillStyle).toBe('black')
    expect(ctx.lineDashOffset).toBe(3)
    expect(complaints).toHaveBeenCalledTimes(1)
  })

  test('nothing is said when all is well', () => {
    const ctx = makeContext()
    draw(ctx, createDrawApart(), () => {
      ctx.fillStyle = 'red'
    })
    expect(ctx.depth()).toBe(0)
    expect(ctx.fillStyle).toBe('black')
    expect(complaints).not.toHaveBeenCalled()
  })
})
