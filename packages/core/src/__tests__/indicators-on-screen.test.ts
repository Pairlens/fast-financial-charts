import { describe, expect, test } from 'bun:test'

import {
  forEachOnScreen,
  rangeOfValues,
} from '../core/indicators/presenters/on-screen'
import { createDefaultIndicatorRegistry } from '../core/indicators/registry'
import { DARK_THEME_TOKENS } from '../core/theme/tokens'
import { makeBars } from './fixtures'
import type { ChartViewport, IndicatorValuePoint } from '../types'

const WIDTH = 1_000

const bars = makeBars(500)

const valuesFor = (
  indexes: Array<number>,
  later = 0,
): Array<IndicatorValuePoint> =>
  indexes.map((index) => ({ ts: bars[index].ts + later, value: index }))

const every = valuesFor(bars.map((_, index) => index))

/** Which values are visited, and the pixel each one gets. */
const visit = (values: Array<IndicatorValuePoint>, viewport: ChartViewport) => {
  const visited: Array<{ value: number; x: number }> = []
  forEachOnScreen({ bars, values, viewport, width: WIDTH }, (point, x, i) => {
    expect(bars[i].ts).toBeGreaterThanOrEqual(point.ts)
    visited.push({ value: Number(point.value), x })
  })
  return visited
}

describe('forEachOnScreen', () => {
  test('visits the values of the bars on screen, where their bars are', () => {
    const visited = visit(every, { startIndex: 100, endIndex: 109 })
    expect(visited).toHaveLength(10)
    visited.forEach(({ value, x }, index) => {
      expect(value).toBe(100 + index)
      expect(x).toBeCloseTo((index + 0.5) * 100, 9)
    })
  })

  test('a bar that is cut by the edge is on screen', () => {
    const visited = visit(every, { startIndex: 100.5, endIndex: 109.5 })
    expect(visited[0]).toEqual({ value: 100, x: 0 })
    expect(visited.at(-1)!.value).toBe(110)
  })

  test('the empty room right of the last bar moves nothing', () => {
    const visited = visit(every, { startIndex: 490, endIndex: 509 })
    expect(visited).toHaveLength(10)
    expect(visited.at(-1)).toEqual({ value: 499, x: 475 })
  })

  test('starts where the values start', () => {
    const late = every.slice(105)
    expect(
      visit(late, { startIndex: 100, endIndex: 109 }).map((v) => v.value),
    ).toEqual([105, 106, 107, 108, 109])
    expect(visit(late, { startIndex: 0, endIndex: 50 })).toEqual([])
    expect(visit([], { startIndex: 0, endIndex: 50 })).toEqual([])
  })

  test('a value between two bars goes to the later one', () => {
    const between = valuesFor([3, 4, 5], 1)
    expect(visit(between, { startIndex: 0, endIndex: 9 })).toEqual([
      { value: 3, x: 450 },
      { value: 4, x: 550 },
      { value: 5, x: 650 },
    ])
  })

  test('values out of order are found all the same', () => {
    const shuffled = valuesFor([7, 2, 300, 5])
    expect(
      visit(shuffled, { startIndex: 0, endIndex: 9 }).map((v) => v.value),
    ).toEqual([7, 2, 5])
  })

  test('looks at what is on screen and not at all there is', () => {
    let read = 0
    const values = every.map(({ ts, value }) => ({
      ts,
      get value() {
        read += 1
        return value
      },
    }))
    const viewport = { startIndex: 480, endIndex: 499 }
    expect(visit(values, viewport)).toHaveLength(20)
    expect(read).toBe(20)
  })
})

describe('rangeOfValues', () => {
  test('goes from the lowest to the highest, with some room', () => {
    const values = [
      { ts: 1, a: 0, b: 100 },
      { ts: 2, a: Number.NaN, b: 40 },
    ]
    expect(rangeOfValues(values, ['a', 'b'], { min: 0, max: 1 })).toEqual({
      min: -8,
      max: 108,
    })
    expect(
      rangeOfValues(values, ['b'], { min: 0, max: 1 }, { padding: 0 }),
    ).toEqual({ min: 40, max: 100 })
  })

  test('has room for lines that are not values', () => {
    expect(
      rangeOfValues([{ ts: 1, a: 10 }], ['a'], { min: 0, max: 1 }, {
        padding: 0,
        including: [30],
      }),
    ).toEqual({ min: 10, max: 30 })
  })

  test('nothing to measure is the fallback', () => {
    const fallback = { min: -1, max: 1 }
    expect(rangeOfValues([], ['a'], fallback)).toEqual(fallback)
    expect(rangeOfValues([{ ts: 1 }], ['a'], fallback)).toEqual(fallback)
  })
})

describe('the volume pane', () => {
  test('each bar stands under its candle, also with room on the right', () => {
    const presenter = createDefaultIndicatorRegistry().get('Volume')!.presenter
    const drawn: Array<{ left: number; width: number }> = []
    const ctx = {
      save() {},
      restore() {},
      fillRect: (left: number, _y: number, width: number) => {
        drawn.push({ left, width })
      },
    } as unknown as CanvasRenderingContext2D

    presenter({
      ctx,
      width: WIDTH,
      height: 100,
      viewport: { startIndex: 490, endIndex: 509 },
      bars,
      values: [],
      indicator: {
        id: 'volume',
        type: 'Volume',
        seriesId: 'primary',
        params: {},
        pane: 'separate',
        color: '#fff',
        visible: true,
      },
      compareMode: 'indexed',
      theme: DARK_THEME_TOKENS,
      priceToY: (price) => price,
    })

    // Ten bars and room for ten more: the last one ends in the middle.
    expect(drawn).toHaveLength(10)
    expect(drawn.map(({ left }) => left)).toEqual(
      Array.from({ length: 10 }, (_, index) => index * 50),
    )
  })
})
