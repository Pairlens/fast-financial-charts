import { describe, expect, test } from 'bun:test'

import { compareSeries } from '../core/data/compare-series'
import { createPriceProjection } from '../core/data/price-projection'
import { makeBars } from './fixtures'

const HEIGHT = 400

const firstCloseAt = (compared: ReturnType<typeof compareSeries>[number]) =>
  createPriceProjection(compared.frame, HEIGHT).toScale(compared.bars[0].close)

describe('compared series', () => {
  test('indexed: every series counts from 100 at its first visible close', () => {
    const compared = compareSeries({
      series: [
        { id: 'A', bars: makeBars(30, 100) },
        { id: 'B', bars: makeBars(30, 200) },
      ],
      compareMode: 'indexed',
      viewport: { startIndex: 5, endIndex: 29 },
      priceScaleMode: 'normal',
    })

    expect(compared).toHaveLength(2)
    expect(firstCloseAt(compared[0])).toBe(100)
    expect(firstCloseAt(compared[1])).toBe(100)
    expect(compared[0].frame.mode).toBe('indexedTo100')
    expect(compared[1].frame.range).toEqual(compared[0].frame.range)
  })

  test('takes the same moments of a series with a shorter history', () => {
    const long = makeBars(300, 100)
    const short = makeBars(300, 200).slice(200)
    const [, compared] = compareSeries({
      series: [
        { id: 'A', bars: long },
        { id: 'B', bars: short },
      ],
      compareMode: 'indexed',
      viewport: { startIndex: 250, endIndex: 299 },
      priceScaleMode: 'normal',
    })

    expect(compared.bars).toHaveLength(50)
    expect(compared.bars[0].ts).toBe(long[250].ts)
  })

  test('a series that begins on screen is drawn from where it begins', () => {
    const long = makeBars(300, 100)
    const [, compared] = compareSeries({
      series: [
        { id: 'A', bars: long },
        { id: 'B', bars: makeBars(300, 200).slice(270) },
      ],
      compareMode: 'price',
      viewport: { startIndex: 250, endIndex: 299 },
      priceScaleMode: 'normal',
    })

    expect(compared.bars).toHaveLength(30)
    expect(compared.bars[0].ts).toBe(long[270].ts)
  })

  test('a series with nothing on screen has no bars', () => {
    const [, compared] = compareSeries({
      series: [
        { id: 'A', bars: makeBars(300, 100) },
        { id: 'B', bars: makeBars(300, 200).slice(0, 100) },
      ],
      compareMode: 'price',
      viewport: { startIndex: 250, endIndex: 299 },
      priceScaleMode: 'normal',
    })

    expect(compared.bars).toHaveLength(0)
  })

  test('dual-axis: a range each, and margins and inversion for both', () => {
    const compared = compareSeries({
      series: [
        { id: 'A', bars: makeBars(30, 100) },
        { id: 'B', bars: makeBars(30, 5000) },
      ],
      compareMode: 'dual-axis',
      viewport: { startIndex: 0, endIndex: 29 },
      priceScaleMode: 'normal',
      scaleMargins: { top: 0.2, bottom: 0.2 },
      inverted: true,
    })

    for (const { bars, frame } of compared) {
      const projection = createPriceProjection(frame, HEIGHT)
      const heights = bars.map((bar) => projection.toY(bar.close))
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(HEIGHT * 0.2)
      expect(Math.max(...heights)).toBeLessThanOrEqual(HEIGHT * 0.8)
      expect(frame.range.min).toBeGreaterThan(frame.range.max)
    }
  })
})
