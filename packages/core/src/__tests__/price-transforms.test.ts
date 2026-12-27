import { describe, expect, test } from 'bun:test'

import {
  computeSimpleAtr,
  heikinAshiBar,
  isPriceTransformChartType,
  toHeikinAshiBars,
  toKagiBars,
  toLineBreakBars,
  toPointFigureBars,
  toRenkoBars,
  transformBarsForChartType,
} from '../core/data/price-transforms'
import { createFakeChart } from './fake-chart'
import type { ChartBar } from '../types'

const BASE_TS = 1_700_000_000_000

/** Tight bars around a close series: open = previous close, small wicks. */
const barsFromCloses = (closes: Array<number>): Array<ChartBar> =>
  closes.map((close, i) => {
    const open = i > 0 ? closes[i - 1] : close
    return {
      ts: BASE_TS + i * 60_000,
      open,
      high: Math.max(open, close) + 0.1,
      low: Math.min(open, close) - 0.1,
      close,
      volume: 10,
    }
  })

/** Strongly trending bars for render-integration tests (default ATR path). */
const makeTrendingBars = (count: number, start = 100): Array<ChartBar> =>
  barsFromCloses(Array.from({ length: count }, (_, i) => start + i * 2))

describe('computeSimpleAtr', () => {
  test('averages the true range of the last 14 bars', () => {
    const bars = barsFromCloses([100, 101, 102, 103])
    // Each TR = high - low = |move| + 0.2 = 1.2
    expect(computeSimpleAtr(bars)).toBeCloseTo(1.2, 6)
  })

  test('falls back to 1% of last close for degenerate input', () => {
    expect(computeSimpleAtr([])).toBe(0)
    const single = barsFromCloses([200])
    expect(computeSimpleAtr(single)).toBeCloseTo(2, 6)
    // Zero-range bars → ATR 0 → fallback
    const flat: Array<ChartBar> = [100, 100, 100].map((close, i) => ({
      ts: BASE_TS + i,
      open: close,
      high: close,
      low: close,
      close,
      volume: 0,
    }))
    expect(computeSimpleAtr(flat)).toBeCloseTo(1, 6)
  })
})

describe('toRenkoBars', () => {
  test('uptrend produces contiguous up bricks', () => {
    const bars = barsFromCloses([100, 101, 102, 103, 105])
    const bricks = toRenkoBars(bars, 1)

    expect(bricks).toHaveLength(5)
    for (const brick of bricks) {
      expect(brick.close).toBeGreaterThan(brick.open)
      expect(brick.close - brick.open).toBeCloseTo(1, 6)
      expect(brick.high).toBeCloseTo(brick.close, 6)
      expect(brick.low).toBeCloseTo(brick.open, 6)
    }
    // Edges are contiguous within the trend
    for (let i = 1; i < bricks.length; i += 1) {
      expect(bricks[i].open).toBeCloseTo(bricks[i - 1].close, 6)
    }
    expect(bricks[0].open).toBeCloseTo(100, 6)
    expect(bricks[4].close).toBeCloseTo(105, 6)
  })

  test('a single bar can complete multiple bricks sharing its ts', () => {
    const bars = barsFromCloses([100, 103.5])
    const bricks = toRenkoBars(bars, 1)

    expect(bricks).toHaveLength(3)
    for (const brick of bricks) {
      expect(brick.ts).toBe(bars[1].ts)
    }
  })

  test('reversal requires a 2x brickSize move', () => {
    // Up to 102 (bricks 100→101, 101→102; current brick spans 101..102).
    // A drop to 100.5 is only 1.5 below the top edge — no reversal.
    const noReversal = toRenkoBars(barsFromCloses([100, 102, 100.5]), 1)
    expect(noReversal).toHaveLength(2)
    expect(noReversal.every((b) => b.close > b.open)).toBe(true)

    // A drop to 100 is 2 full bricks below the top edge — down brick forms,
    // opening at the current brick's lower edge (101).
    const reversed = toRenkoBars(barsFromCloses([100, 102, 100]), 1)
    expect(reversed).toHaveLength(3)
    const down = reversed[2]
    expect(down.open).toBeCloseTo(101, 6)
    expect(down.close).toBeCloseTo(100, 6)
    expect(down.close).toBeLessThan(down.open)
  })

  test('empty input and degenerate brick size produce no bricks', () => {
    expect(toRenkoBars([], 1)).toHaveLength(0)
    expect(toRenkoBars(barsFromCloses([100, 101]), 0)).toHaveLength(0)
  })
})

describe('toLineBreakBars', () => {
  test('rising closes each produce a new up line', () => {
    const bars = barsFromCloses([1, 2, 3, 4])
    const lines = toLineBreakBars(bars)

    expect(lines).toHaveLength(4)
    // Lines open at the previous line close
    for (let i = 1; i < lines.length; i += 1) {
      expect(lines[i].open).toBeCloseTo(lines[i - 1].close, 6)
      expect(lines[i].close).toBeGreaterThan(lines[i].open)
    }
  })

  test('closes inside the previous 3-line range produce no line', () => {
    const lines = toLineBreakBars(barsFromCloses([1, 2, 3, 2.5]))
    // 2.5 is between min(1,2,3) and max(1,2,3) → no new line
    expect(lines).toHaveLength(3)
  })

  test('a close below the min of the previous 3 closes reverses down', () => {
    const lines = toLineBreakBars(barsFromCloses([1, 2, 3, 0.5]))
    expect(lines).toHaveLength(4)
    const down = lines[3]
    expect(down.open).toBeCloseTo(3, 6)
    expect(down.close).toBeCloseTo(0.5, 6)
    expect(down.close).toBeLessThan(down.open)
  })

  test('the break window only considers the previous 3 lines', () => {
    // Line closes: 1,2,3,4 — window is (2,3,4), min=2
    expect(toLineBreakBars(barsFromCloses([1, 2, 3, 4, 2.5]))).toHaveLength(4)
    expect(toLineBreakBars(barsFromCloses([1, 2, 3, 4, 1.5]))).toHaveLength(5)
  })

  test('empty input produces no lines', () => {
    expect(toLineBreakBars([])).toHaveLength(0)
  })
})

describe('toKagiBars', () => {
  test('a counter-move of the reversal amount completes the segment', () => {
    const bars = barsFromCloses([100, 102, 101.5, 100.5])
    const segments = toKagiBars(bars, 1)

    expect(segments).toHaveLength(2)
    // Completed up segment: start 100 → extreme 102
    expect(segments[0].open).toBeCloseTo(100, 6)
    expect(segments[0].close).toBeCloseTo(102, 6)
    expect(segments[0].ts).toBe(bars[3].ts) // ts of the reversal candle
    // Trailing in-progress down segment from the extreme
    expect(segments[1].open).toBeCloseTo(102, 6)
    expect(segments[1].close).toBeCloseTo(100.5, 6)
    expect(segments[1].close).toBeLessThan(segments[1].open)
  })

  test('moves with the trend extend the current segment', () => {
    const segments = toKagiBars(barsFromCloses([100, 101, 103, 104]), 1)
    expect(segments).toHaveLength(1)
    expect(segments[0].open).toBeCloseTo(100, 6)
    expect(segments[0].close).toBeCloseTo(104, 6)
  })

  test('sub-reversal counter-moves are absorbed', () => {
    const segments = toKagiBars(barsFromCloses([100, 102, 101.5, 103]), 1)
    expect(segments).toHaveLength(1)
    expect(segments[0].close).toBeCloseTo(103, 6)
  })

  test('empty input and degenerate reversal produce no segments', () => {
    expect(toKagiBars([], 1)).toHaveLength(0)
    expect(toKagiBars(barsFromCloses([100, 105]), 0)).toHaveLength(0)
  })
})

describe('toPointFigureBars', () => {
  test('an uptrend builds a single X column snapped to whole boxes', () => {
    const columns = toPointFigureBars(barsFromCloses([100, 101, 102.5, 105]), 1)

    expect(columns).toHaveLength(1)
    expect(columns[0].open).toBeCloseTo(100, 6)
    expect(columns[0].close).toBeCloseTo(105, 6)
    expect(columns[0].close).toBeGreaterThan(columns[0].open)
  })

  test('a 3-box counter-move starts a new O column', () => {
    const columns = toPointFigureBars(barsFromCloses([100, 105, 101.9]), 1)

    expect(columns).toHaveLength(2)
    // Completed X column
    expect(columns[0].open).toBeCloseTo(100, 6)
    expect(columns[0].close).toBeCloseTo(105, 6)
    // O column starts one box below the top and extends in whole boxes
    expect(columns[1].open).toBeCloseTo(104, 6)
    expect(columns[1].close).toBeCloseTo(102, 6)
    expect(columns[1].close).toBeLessThan(columns[1].open)
  })

  test('counter-moves under 3 boxes do not reverse', () => {
    const columns = toPointFigureBars(barsFromCloses([100, 105, 102.5]), 1)
    expect(columns).toHaveLength(1)
    expect(columns[0].close).toBeCloseTo(105, 6)
  })

  test('empty input and degenerate box size produce no columns', () => {
    expect(toPointFigureBars([], 1)).toHaveLength(0)
    expect(toPointFigureBars(barsFromCloses([100, 105]), 0)).toHaveLength(0)
  })
})

describe('transformBarsForChartType', () => {
  test('dispatches every price-transform chart type', () => {
    const bars = makeTrendingBars(30)
    for (const chartType of [
      'renko',
      'lineBreak',
      'kagi',
      'pointFigure',
    ] as const) {
      expect(isPriceTransformChartType(chartType)).toBe(true)
      const transformed = transformBarsForChartType(bars, chartType)
      expect(transformed.length).toBeGreaterThan(0)
      for (const bar of transformed) {
        expect(Number.isFinite(bar.open)).toBe(true)
        expect(Number.isFinite(bar.close)).toBe(true)
        expect(bar.high).toBeGreaterThanOrEqual(bar.low)
      }
    }
  })

  test('non-transform chart types are rejected by the guard', () => {
    expect(isPriceTransformChartType('candles')).toBe(false)
    expect(isPriceTransformChartType('heikinAshi')).toBe(false)
    expect(isPriceTransformChartType('column')).toBe(false)
  })
})

describe('toHeikinAshiBars', () => {
  test('each bar opens in the middle of the one before', () => {
    const bars = barsFromCloses([100, 104, 102])
    const averaged = toHeikinAshiBars(bars)

    expect(averaged).toHaveLength(3)
    averaged.forEach((bar, index) => {
      const { open, high, low, close } = bars[index]
      expect(bar.close).toBeCloseTo((open + high + low + close) / 4, 9)
      expect(bar.high).toBeGreaterThanOrEqual(Math.max(bar.open, bar.close))
      expect(bar.low).toBeLessThanOrEqual(Math.min(bar.open, bar.close))
      if (index === 0) return
      const before = averaged[index - 1]
      expect(bar.open).toBeCloseTo((before.open + before.close) / 2, 9)
    })
  })

  test('the last one can be made alone', () => {
    const bars = barsFromCloses([100, 104, 102, 107])
    const averaged = toHeikinAshiBars(bars)
    expect(heikinAshiBar(bars[3], averaged[2])).toEqual(averaged[3])
  })
})

describe('charts of bars made from others', () => {
  const BRICKS = ['renko', 'lineBreak', 'kagi', 'pointFigure'] as const

  test.each([...BRICKS])('%s: draws what it made, up to the newest bar', (type) => {
    const bars = makeTrendingBars(40)
    const made = transformBarsForChartType(bars, type)
    expect(made.length).toBeGreaterThan(0)

    const { candle, bar, thickLine, result } = createFakeChart().render(bars, type)

    // A body and a wick each, and the last one on the last bar of the chart.
    expect(candle).toHaveLength(1)
    expect(candle[0].items).toHaveLength(made.length * 2)
    expect(candle[0].items[0][4]).toBe(bars.length - made.length)
    expect(candle[0].items.at(-1)![4]).toBe(bars.length - 1)
    expect(bar).toHaveLength(0)
    expect(thickLine).toHaveLength(0)

    const { min, max } = result.frame.range
    expect(max).toBeGreaterThanOrEqual(Math.max(...made.map((b) => b.high)))
    expect(min).toBeLessThanOrEqual(Math.min(...made.map((b) => b.low)))
  })

  test('a price that never moved makes no bricks, and no fault', () => {
    const flat = barsFromCloses(Array.from({ length: 10 }, () => 100))
    const { candle, result } = createFakeChart().render(flat, 'renko')

    expect(candle.flatMap((draw) => draw.items)).toHaveLength(0)
    expect(Number.isFinite(result.frame.range.min)).toBe(true)
    expect(Number.isFinite(result.frame.range.max)).toBe(true)
  })
})
