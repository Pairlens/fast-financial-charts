import { describe, expect, test } from 'bun:test'

import { paintOf } from '../core/drawings/paint'
import { createDefaultDrawingRegistry } from '../core/drawings/registry'
import { resolveTheme } from '../core/theme/resolve-theme'
import type { CircleDrawing } from '../types'

const makeCircle = (): CircleDrawing => ({
  id: 'circle_1',
  type: 'circle',
  color: '#ffb020',
  lineWidth: 1.5,
  visible: true,
  points: [
    { ts: 100, price: 50 },
    { ts: 110, price: 45 },
  ],
})

describe('drawing registry circle resize behavior', () => {
  test('moving center handle shifts circle without changing radius', () => {
    const registry = createDefaultDrawingRegistry()
    const definition = registry.get('circle')
    expect(definition?.onHandleResize).toBeDefined()

    const updated = definition!.onHandleResize!(makeCircle(), 'start', {
      ts: 105,
      price: 52,
    })
    expect(updated.type).toBe('circle')

    if (updated.type !== 'circle') {
      throw new Error('Expected circle drawing')
    }

    expect(updated.points[0]).toEqual({ ts: 105, price: 52 })
    expect(updated.points[1]).toEqual({ ts: 115, price: 47 })
  })

  test('moving radius handle changes only radius point', () => {
    const registry = createDefaultDrawingRegistry()
    const definition = registry.get('circle')
    expect(definition?.onHandleResize).toBeDefined()

    const updated = definition!.onHandleResize!(makeCircle(), 'end', {
      ts: 120,
      price: 55,
    })
    expect(updated.type).toBe('circle')

    if (updated.type !== 'circle') {
      throw new Error('Expected circle drawing')
    }

    expect(updated.points[0]).toEqual({ ts: 100, price: 50 })
    expect(updated.points[1]).toEqual({ ts: 120, price: 55 })
  })
})

describe('the green and red of a drawing', () => {
  const drawing = makeCircle()

  test('are those of the candles, until a theme has its own', () => {
    const candles = { upCandle: '#aaaaaa', downCandle: '#555555' }
    const quiet = paintOf(drawing, resolveTheme(candles))
    expect([quiet.up, quiet.down]).toEqual(['#aaaaaa', '#555555'])
    const own = resolveTheme({
      ...candles,
      drawingUp: '#40c786',
      drawingDown: '#e94f55',
    })
    const loud = paintOf(drawing, own)
    expect([loud.up, loud.down]).toEqual(['#40c786', '#e94f55'])
  })
})

describe('a picture of a drawing, without a chart', () => {
  /** Every colour it paints with. */
  const colorsOf = (theme?: ReturnType<typeof resolveTheme>): Set<string> => {
    const colors = new Set<string>()
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_, name) =>
        name === 'measureText' ? () => ({ width: 10 }) : () => undefined,
      set: (_, name, value) => {
        if (name === 'fillStyle' || name === 'strokeStyle') colors.add(value)
        return true
      },
    })
    createDefaultDrawingRegistry()
      .get('fibonacci')!
      .render({
        ctx,
        drawing: {
          id: 'fib',
          type: 'fibonacci',
          color: '#7aa2ff',
          lineWidth: 2,
          visible: true,
          points: [
            { ts: 10, price: 10 },
            { ts: 90, price: 90 },
          ],
        },
        width: 100,
        height: 100,
        bars: [],
        toX: (ts) => ts,
        toY: (price) => 100 - price,
        theme,
      })
    return colors
  }

  test('has nothing behind it when it does not know the ground', () => {
    const colors = [...colorsOf()].filter((color) => color.startsWith('rgba(0'))
    expect(colors.every((color) => color.endsWith(', 0)'))).toBe(true)
  })

  test('stands on the ground of the theme it is given', () => {
    const theme = resolveTheme({ background: '#14110d' })
    expect(colorsOf(theme)).toContain('#14110d')
  })
})
