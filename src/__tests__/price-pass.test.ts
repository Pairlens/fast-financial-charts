import { describe, expect, test } from 'bun:test'

import { createPriceProjection } from '../core/data/price-projection'
import { toHeikinAshiBars } from '../core/data/price-transforms'
import {
  computeViewportUniforms,
  createValueScale,
} from '../core/render/webgl/shaders/viewport-uniforms'
import {
  DRAWN_TYPES,
  createFakeChart,
  difference,
  inPixels,
} from './fake-chart'
import { makeBars } from './fixtures'
import type { PriceScaleMode } from '../types/viewport'
import type { ChartBar, ChartType } from '../types'

/** A live tick: the last bar is another object with another close. */
const tick = (bars: Array<ChartBar>, close: number): void => {
  const last = bars[bars.length - 1]
  bars[bars.length - 1] = {
    ...last,
    close,
    high: Math.max(last.high, close),
    low: Math.min(last.low, close),
  }
}

const BRICKS: ReadonlyArray<ChartType> = [
  'renko',
  'lineBreak',
  'kagi',
  'pointFigure',
]

const fromBars = (types: ReadonlyArray<ChartType>) =>
  types.filter((type) => !BRICKS.includes(type))

describe('a live tick', () => {
  test.each([...DRAWN_TYPES])(
    '%s: ticks leave the picture a chart draws from nothing',
    (type) => {
      const chart = createFakeChart()
      const bars = makeBars(80)
      chart.render(bars, type)

      // Up, down, far out of what was on screen, and back again.
      for (const close of [125, 124.8, 126.1, 240, 60, 125]) {
        tick(bars, close)
        const live = chart.render(bars, type, 'last bar')
        const fresh = createFakeChart().render(bars, type)
        expect(live.result.frame).toEqual(fresh.result.frame)
        expect(difference(live, fresh)).toBeLessThan(0.01)
      }
    },
  )

  test.each(fromBars(DRAWN_TYPES))(
    '%s: sends its bar and not the others',
    (type) => {
      const chart = createFakeChart()
      const bars = makeBars(5_000)
      const all = chart.render(bars, type).uploaded
      tick(bars, 700)
      const one = chart.render(bars, type, 'last bar').uploaded

      expect(one).toBeGreaterThan(0)
      // A curve bends from two bars before, so it sends a few more.
      expect(one * 1_000).toBeLessThan(all)
    },
  )

  test('is not lost when the chart moves in the same frame', () => {
    const chart = createFakeChart()
    const bars = makeBars(300)
    chart.render(bars, 'candles')

    tick(bars, 130)
    const viewport = { startIndex: 210.5, endIndex: 299 }
    const live = chart.render(bars, 'candles', 'last bar', { viewport })
    const fresh = createFakeChart().render(bars, 'candles', 'bars', {
      viewport,
    })

    expect(difference(live, fresh)).toBeLessThan(0.01)
  })

  test('on Heikin-Ashi moves the average of its bar', () => {
    const chart = createFakeChart()
    const bars = makeBars(40)
    chart.render(bars, 'heikinAshi')
    tick(bars, 131)
    chart.render(bars, 'heikinAshi', 'last bar')

    expect(chart.state.drawn).toEqual(toHeikinAshiBars(bars))
  })
})

describe('moving the chart', () => {
  test.each([...DRAWN_TYPES])('%s: sends nothing', (type) => {
    const chart = createFakeChart()
    const bars = makeBars(400)
    chart.render(bars, type)

    const viewport = { startIndex: 120.25, endIndex: 260.75 }
    const moved = chart.render(bars, type, 'view', { viewport })
    const fresh = createFakeChart().render(bars, type, 'bars', { viewport })

    expect(moved.uploaded).toBe(0)
    expect(moved.result).toEqual(fresh.result)
    expect(difference(moved, fresh)).toBeLessThan(0.01)
  })

  test('draws the bars on screen, and one more on both sides', () => {
    const chart = createFakeChart()
    const bars = makeBars(10_000)
    const indexes = (startIndex: number, endIndex: number) => {
      const { candle } = chart.render(bars, 'candles', 'bars', {
        viewport: { startIndex, endIndex },
      })
      return [...new Set(candle[0].items.map((item) => item[4]))]
    }

    expect(indexes(5_000, 5_002)).toEqual([4_999, 5_000, 5_001, 5_002, 5_003])
    expect(indexes(5_000.5, 5_001.5)).toEqual([4_999, 5_000, 5_001, 5_002, 5_003])
    expect(indexes(0, 1)).toEqual([0, 1, 2])
    expect(indexes(9_998, 10_020)).toEqual([9_997, 9_998, 9_999])
  })

  test.each(['line', 'area', 'stepLine', 'hlcArea'] as const)(
    '%s: the line reaches both edges of the plot',
    (type) => {
      const chart = createFakeChart()
      const frame = chart.render(makeBars(1_000), type, 'bars', {
        viewport: { startIndex: 400.3, endIndex: 460.8 },
      })
      const x = inPixels(frame, 'thickLine')[0].map((corner) => corner[0])
      expect(Math.min(...x)).toBeLessThanOrEqual(0)
      expect(Math.max(...x)).toBeGreaterThanOrEqual(1920)
    },
  )
})

describe('when everything is sent again', () => {
  const isWhole = (
    before: (chart: ReturnType<typeof createFakeChart>) => void,
    bars: Array<ChartBar>,
    type: ChartType,
    more?: Parameters<ReturnType<typeof createFakeChart>['render']>[3],
  ) => {
    const chart = createFakeChart()
    before(chart)
    const live = chart.render(bars, type, 'last bar', more)
    const fresh = createFakeChart().render(bars, type, 'bars', more)
    expect(live.uploaded).toBe(fresh.uploaded)
    expect(difference(live, fresh)).toBeLessThan(0.01)
  }

  test('nothing was drawn before', () => {
    isWhole(() => {}, makeBars(30), 'candles')
  })

  test('there is another number of bars', () => {
    isWhole((chart) => chart.render(makeBars(30), 'candles'), makeBars(31), 'candles')
  })

  test('another chart type was drawn with the same buffer', () => {
    isWhole((chart) => chart.render(makeBars(30), 'column'), makeBars(30), 'candles')
    isWhole((chart) => chart.render(makeBars(30), 'renko'), makeBars(30), 'candles')
  })

  test('the scale became logarithmic', () => {
    isWhole((chart) => chart.render(makeBars(30), 'candles'), makeBars(30), 'candles', {
      priceScaleMode: 'logarithmic',
    })
  })

  test('the columns stand on another value', () => {
    isWhole((chart) => chart.render(makeBars(30), 'histogram'), makeBars(30), 'histogram', {
      histogramBaseValue: 100,
    })
  })

  test('several series were compared in between', () => {
    isWhole(
      (chart) => {
        chart.render(makeBars(30), 'candles')
        chart.render(
          [
            { id: 'a', bars: makeBars(30) },
            { id: 'b', bars: makeBars(30, 50) },
          ],
          'candles',
        )
      },
      makeBars(30),
      'candles',
    )
  })

  test('two charts do not know of each other', () => {
    const a = createFakeChart()
    const b = createFakeChart()
    a.render(makeBars(50), 'candles')
    b.render(makeBars(10), 'candles')

    expect(a.render(makeBars(50), 'candles', 'view').candle[0].items).toHaveLength(100)
    expect(b.render(makeBars(10), 'candles', 'view').candle[0].items).toHaveLength(20)
  })
})

describe('where prices land', () => {
  const modes: Array<PriceScaleMode> = [
    'normal',
    'logarithmic',
    'percentage',
    'indexedTo100',
  ]

  test.each(modes)('%s: a candle is where the axis has its price', (mode) => {
    const bars = makeBars(60)
    const frame = createFakeChart().render(bars, 'candles', 'bars', {
      priceScaleMode: mode,
      scaleMargins: { top: 0.1, bottom: 0.2 },
    })
    const { toY } = createPriceProjection(frame.result.frame, 1080)

    inPixels(frame, 'candle')[0].forEach(([open, high, low, close], item) => {
      const bar = bars[item >> 1]
      expect(open).toBeCloseTo(toY(bar.open), 1)
      expect(high).toBeCloseTo(toY(bar.high), 1)
      expect(low).toBeCloseTo(toY(bar.low), 1)
      expect(close).toBeCloseTo(toY(bar.close), 1)
    })
  })

  test.each(['normal', 'logarithmic'] as const)(
    '%s: a cent on a bitcoin is not lost on the way',
    (mode) => {
      // One dollar from top to bottom: a cent is ten pixels.
      const bars = Array.from({ length: 50 }, (_, index) => {
        const close = 104_321 + (index % 100) / 100
        return {
          ts: index * 60_000,
          open: close,
          high: close + 0.25,
          low: close - 0.25,
          close,
          volume: 1,
        }
      })
      const frame = createFakeChart().render(bars, 'candles', 'bars', {
        priceScaleMode: mode,
      })
      const { toY } = createPriceProjection(frame.result.frame, 1080)

      inPixels(frame, 'candle')[0].forEach(([, , , close], item) => {
        expect(Math.abs(close - toY(bars[item >> 1].close))).toBeLessThan(0.05)
      })
    },
  )

  test('percent on Heikin-Ashi count from a price and not from an average', () => {
    const bars = makeBars(60)
    const { result } = createFakeChart().render(bars, 'heikinAshi', 'bars', {
      priceScaleMode: 'percentage',
      viewport: { startIndex: 20, endIndex: 59 },
    })
    expect(result.frame.basePrice).toBe(bars[20].close)
  })

  test('the uniforms put bars and prices in clip space', () => {
    const viewport = { startIndex: 10, endIndex: 39 }
    for (const mode of modes) {
      const frame = { range: { min: 90, max: 110 }, mode, basePrice: 98 }
      const values = createValueScale(mode === 'logarithmic', 101.3)
      const uniforms = computeViewportUniforms(viewport, frame, values, 1920, 1080)
      const plot = createPriceProjection(frame, 2)

      for (const price of [91, 97.5, 100, 109]) {
        expect(
          values.toValue(price) * uniforms.yScale + uniforms.yOffset,
        ).toBeCloseTo(1 - plot.toY(price), 9)
      }
      for (const index of [10, 20, 39]) {
        expect(index * uniforms.xScale + uniforms.xOffset).toBeCloseTo(
          ((index - 10 + 0.5) / 30) * 2 - 1,
          9,
        )
      }
      expect(uniforms).toMatchObject({ viewportW: 1920, viewportH: 1080 })
      // A bar fills 80% of its place, and never less than a pixel.
      expect(uniforms.halfW).toBe(0.8 / 30)
    }
  })

  test('a bar is never thinner than a pixel', () => {
    const values = createValueScale(false, 100)
    const frame = {
      range: { min: 90, max: 110 },
      mode: 'normal' as const,
      basePrice: 0,
    }
    const { halfW } = computeViewportUniforms(
      { startIndex: 0, endIndex: 99_999 },
      frame,
      values,
      1920,
      1080,
    )
    expect(halfW).toBe(1 / 1920)
  })
})

describe('several series', () => {
  test('one of them alone keeps its candles', () => {
    const frame = createFakeChart().render(makeBars(30), 'candles')
    expect(frame.candle).toHaveLength(1)
    expect(frame.line).toHaveLength(0)
  })

  test.each([...DRAWN_TYPES])('%s: become a line each', (type) => {
    const frame = createFakeChart().render(
      [
        { id: 'BTC-USD', bars: makeBars(20) },
        { id: 'ETH-USD', bars: makeBars(20, 50) },
      ],
      type,
    )
    expect(frame.line).toHaveLength(2)
    expect(frame.candle).toHaveLength(0)
    expect(frame.thickLine).toHaveLength(0)
    expect(frame.area).toHaveLength(0)
    expect(Number.isFinite(frame.result.frame.range.min)).toBe(true)
    expect(Number.isFinite(frame.result.frame.range.max)).toBe(true)
  })

  test('stand at their moment and not at their number', () => {
    const at = (ts: number, close: number): ChartBar => ({
      ts,
      open: close,
      high: close + 1,
      low: close - 1,
      close,
      volume: 1,
    })
    const frame = createFakeChart().render(
      [
        {
          id: 'first',
          bars: Array.from({ length: 10 }, (_, i) => at(i, 100 + i)),
        },
        {
          id: 'three bars later',
          bars: Array.from({ length: 10 }, (_, i) => at(i + 3, 200 + i)),
        },
      ],
      'line',
    )
    expect(frame.line[1].items[0][0]).toBeCloseTo((3.5 / 10) * 2 - 1, 5)
  })
})
