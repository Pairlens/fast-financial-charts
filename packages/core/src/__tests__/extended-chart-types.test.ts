import { describe, expect, test } from 'bun:test'

import { writePoints } from '../core/render/webgl/passes/bar-geometry'
import { createValueScale } from '../core/render/webgl/shaders/viewport-uniforms'
import { createFakeChart, inPixels } from './fake-chart'
import { makeBars } from './fixtures'
import type { ChartBar } from '../types'

/** One pixel per dollar, with 0 at the top: y is the price turned around. */
const ONE_TO_ONE = { yRangeOverride: { min: -1080, max: 0 } }

const asPrices = (
  frame: Parameters<typeof inPixels>[0],
  program: Parameters<typeof inPixels>[1],
  draw = 0,
) =>
  inPixels(frame, program)[draw].map((item) =>
    item.map((field) => Math.round(field * 100) / 100),
  )

const twoDigits = (value: number) => Math.round(value * 100) / 100

describe('writePoints', () => {
  const asIs = createValueScale(false, 0)
  const bars: Array<ChartBar> = [10, 12, 11].map((close, i) => ({
    ts: i,
    open: close - 1,
    high: close + 1,
    low: close - 2,
    close,
    volume: 1,
  }))
  const points = (shape: 'step' | 'straight' | 'smooth', of = bars) =>
    Array.from(writePoints(new Float32Array(0), shape, of, 'close', asIs, 0))

  test('a step holds each close until the next', () => {
    expect(points('step')).toEqual([0, 10, 1, 10, 1, 12, 2, 12, 2, 11])
  })

  test('a straight line goes from close to close', () => {
    expect(points('straight')).toEqual([0, 10, 1, 12, 2, 11])
  })

  test('a curve goes through every close', () => {
    const curve = points('smooth')
    expect(curve).toHaveLength((2 * 4 + 1) * 2)
    expect([0, 8, 16].map((at) => curve.slice(at, at + 2))).toEqual([
      [0, 10],
      [1, 12],
      [2, 11],
    ])
  })

  test('one bar is one point and none is none', () => {
    expect(points('step', bars.slice(0, 1))).toEqual([0, 10])
    expect(points('smooth', bars.slice(0, 1))).toEqual([0, 10])
    expect(points('step', [])).toEqual([])
  })
})

describe('what a bar becomes', () => {
  const bars = makeBars(20)
  const [first, second] = bars
  const ohlc = ({ open, high, low, close }: ChartBar) =>
    [open, high, low, close].map(twoDigits)

  const itemsOf = (type: Parameters<ReturnType<typeof createFakeChart>['render']>[1]) => {
    const frame = createFakeChart().render(bars, type, 'bars', ONE_TO_ONE)
    const program = type === 'bar' ? 'bar' : 'candle'
    expect(frame[program]).toHaveLength(1)
    return asPrices(frame, program).map((item) => ({
      ohlc: item.slice(0, 4).map((y) => twoDigits(-y)),
      part: item[5],
    }))
  }

  test('candles: a body and a wick', () => {
    const items = itemsOf('candles')
    expect(items).toHaveLength(40)
    expect(items.slice(0, 2)).toEqual([
      { ohlc: ohlc(first), part: 0 },
      { ohlc: ohlc(first), part: 1 },
    ])
  })

  test('hollow candles: a body that can be hollow and a wick', () => {
    const items = itemsOf('hollowCandles')
    expect(items).toHaveLength(40)
    expect(items.slice(0, 2)).toEqual([
      { ohlc: ohlc(first), part: 2 },
      { ohlc: ohlc(first), part: 1 },
    ])
  })

  test('bar: a stem and two ticks', () => {
    const items = itemsOf('bar')
    expect(items).toHaveLength(60)
    expect(items.slice(0, 3).map(({ part }) => part)).toEqual([0, 1, 2])
  })

  test('high and low: one bar, coloured by the close before', () => {
    const items = itemsOf('highLow')
    expect(items).toHaveLength(20)
    expect(items[1]).toEqual({
      ohlc: ohlc({ ...second, open: first.close }),
      part: 3,
    })
  })

  test('column: from the base to the close, coloured by the close before', () => {
    const items = itemsOf('column')
    expect(items).toHaveLength(20)
    expect(items[1]).toEqual({
      ohlc: ohlc({ ...second, open: first.close, high: second.close, low: 0 }),
      part: 3,
    })
  })

  test('histogram: from the base to the close, coloured by the side', () => {
    const items = itemsOf('histogram')
    expect(items).toHaveLength(20)
    expect(items[1]).toEqual({
      ohlc: ohlc({ ...second, open: 0, high: second.close, low: 0 }),
      part: 0,
    })
  })

  test('step line: one ribbon and nothing below it', () => {
    const frame = createFakeChart().render(bars, 'stepLine')
    expect(frame.thickLine).toHaveLength(1)
    expect(frame.thickLine[0].items).toHaveLength((20 * 2 - 1) * 2)
    expect(frame.area).toHaveLength(0)
  })

  test('area: a ribbon, and a fill down to zero', () => {
    const frame = createFakeChart().render(bars, 'area', 'bars', ONE_TO_ONE)
    expect(frame.thickLine).toHaveLength(1)
    expect(frame.area).toHaveLength(1)
    const [top, bottom] = asPrices(frame, 'area')
    expect(-top[1]).toBeCloseTo(first.close, 1)
    expect(bottom[1]).toBeCloseTo(0, 1)
  })

  test('hlc area: a band between high and low, and three lines', () => {
    const frame = createFakeChart().render(bars, 'hlcArea', 'bars', ONE_TO_ONE)
    expect(frame.candle).toHaveLength(0)
    expect(frame.area).toHaveLength(1)
    expect(frame.area[0].items).toHaveLength(40)
    const [high, low] = asPrices(frame, 'area')
    expect(-high[1]).toBeCloseTo(first.high, 1)
    expect(-low[1]).toBeCloseTo(first.low, 1)

    expect(frame.thickLine).toHaveLength(3)
    const starts = [0, 1, 2].map((draw) => -asPrices(frame, 'thickLine', draw)[0][1])
    expect(starts[0]).toBeCloseTo(first.high, 1)
    expect(starts[1]).toBeCloseTo(first.low, 1)
    expect(starts[2]).toBeCloseTo(first.close, 1)
  })
})
