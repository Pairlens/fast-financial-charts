import { describe, expect, test } from 'bun:test'

import { createPriceProjection } from '../core/data/price-projection'
import {
  createCoordinateHelpers,
  createSeriesCoordinateHelpers,
} from '../core/primitives/coordinates'
import type { ChartBar } from '../types/data'

describe('createCoordinateHelpers', () => {
  const bars: Array<ChartBar> = [
    { ts: 1000, open: 100, high: 110, low: 90, close: 105, volume: 50 },
    { ts: 2000, open: 105, high: 115, low: 95, close: 110, volume: 60 },
    { ts: 3000, open: 110, high: 120, low: 100, close: 115, volume: 70 },
    { ts: 4000, open: 115, high: 125, low: 105, close: 120, volume: 80 },
    { ts: 5000, open: 120, high: 130, low: 110, close: 125, volume: 90 },
  ]

  const viewport = { startIndex: 0, endIndex: 4 }
  // Plot dimensions: the caller has already subtracted the axis gutters
  // (e.g. a 500px container with a 100px price axis).
  const plotWidth = 400
  const projection = createPriceProjection(
    { range: { min: 90, max: 130 }, mode: 'normal', basePrice: 0 },
    400,
  )

  const helpers = createCoordinateHelpers(
    viewport,
    projection,
    plotWidth,
    bars,
  )

  test('indexToX converts bar index to pixel X', () => {
    // plotWidth = 400
    // total = 4 - 0 + 1 = 5
    // For index 0: relative = 0 - 0 + 0.5 = 0.5, x = (0.5 / 5) * 400 = 40
    expect(helpers.indexToX(0)).toBe(40)
    // For index 2: relative = 2 - 0 + 0.5 = 2.5, x = (2.5 / 5) * 400 = 200
    expect(helpers.indexToX(2)).toBe(200)
    // For index 4: relative = 4 - 0 + 0.5 = 4.5, x = (4.5 / 5) * 400 = 360
    expect(helpers.indexToX(4)).toBe(360)
  })

  test('xToIndex converts pixel X back to bar index', () => {
    // Round-trip: indexToX → xToIndex should give back the same index
    for (let i = 0; i <= 4; i++) {
      const x = helpers.indexToX(i)
      expect(helpers.xToIndex(x)).toBe(i)
    }
  })

  test('priceToY converts price to pixel Y', () => {
    // In normal mode, valueToYScaled maps price linearly:
    // y = (1 - (price - min) / (max - min)) * height
    // For price = 130 (max): y = (1 - 1) * 400 = 0
    expect(helpers.priceToY(130)).toBeCloseTo(0, 1)
    // For price = 90 (min): y = (1 - 0) * 400 = 400
    expect(helpers.priceToY(90)).toBeCloseTo(400, 1)
    // For price = 110 (midpoint): y = (1 - 0.5) * 400 = 200
    expect(helpers.priceToY(110)).toBeCloseTo(200, 1)
  })

  test('yToPrice converts pixel Y back to price', () => {
    // Round-trip test
    for (const price of [90, 100, 110, 120, 130]) {
      const y = helpers.priceToY(price)
      expect(helpers.yToPrice(y)).toBeCloseTo(price, 5)
    }
  })

  test('timeToX finds bar by timestamp', () => {
    // ts=3000 is index 2, which should map to x = 200
    expect(helpers.timeToX(3000)).toBe(200)
  })

  test('timeToX knows where a bar still to come will be', () => {
    expect(helpers.timeToX(6000)).toBeCloseTo(440, 9)
    expect(helpers.timeToX(9999)).toBeCloseTo(680, 9) // in the bar of 9000
  })

  test('timeToX returns null for a time without a bar among the bars', () => {
    expect(helpers.timeToX(1500)).toBeNull() // between bars
    expect(helpers.timeToX(500)).toBeNull() // before first bar
  })

  test('timeToX returns null for empty bars', () => {
    const emptyHelpers = createCoordinateHelpers(
      viewport,
      projection,
      plotWidth,
      [],
    )
    expect(emptyHelpers.timeToX(1000)).toBeNull()
  })
})

describe('createSeriesCoordinateHelpers', () => {
  const bar = (ts: number): ChartBar => ({
    ts,
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  })
  const candles = [1000, 2000, 3000, 4000, 5000].map(bar)
  const viewport = { startIndex: 0, endIndex: 9 }
  const projection = createPriceProjection(
    { range: { min: 0, max: 1 }, mode: 'normal', basePrice: 0 },
    100,
  )
  // Starts later, has a gap at 4000 and goes on after the last candle.
  const own = [2000, 3000, 5000, 6000, 8000].map((ts) => ({ ts }))
  const helpers = createSeriesCoordinateHelpers(
    viewport,
    projection,
    1000,
    candles,
    own,
  )
  const candle = createCoordinateHelpers(viewport, projection, 1000, candles)

  test('its bars stand under the candles of their time', () => {
    expect(helpers.indexToX(0)).toBe(candle.indexToX(1))
    expect(helpers.indexToX(1)).toBe(candle.indexToX(2))
    expect(helpers.indexToX(2)).toBe(candle.indexToX(4))
    expect(helpers.timeToX(3000)).toBe(candle.indexToX(2))
  })

  test('and after the last candle where that time will be', () => {
    expect(helpers.indexToX(3)).toBe(candle.indexToX(5))
    expect(helpers.indexToX(4)).toBe(candle.indexToX(7))
    expect(helpers.timeToX(8000)).toBe(candle.indexToX(7))
  })

  test('half an index is the edge of the bar, next to a gap too', () => {
    const width = 1000 / 10
    expect(helpers.indexToX(1.5 - 1e-9) - helpers.indexToX(0.5)).toBeCloseTo(
      width,
      3,
    )
    expect(helpers.indexToX(-0.5)).toBeCloseTo(helpers.indexToX(0) - 50, 6)
    expect(helpers.indexToX(4.4)).toBeCloseTo(helpers.indexToX(4) + 40, 6)
  })

  test('an x is the bar it shows', () => {
    for (let index = 0; index < own.length; index += 1) {
      expect(helpers.xToIndex(helpers.indexToX(index))).toBe(index)
    }
  })
})
