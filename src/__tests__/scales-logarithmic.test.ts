import { describe, expect, test } from 'bun:test'
import {
  computePriceRangeForMode,
  expandRangeForMargins,
} from '../core/data/scales'
import type { ChartBar } from '../types'

const bar = (price: number): ChartBar => ({
  ts: price,
  open: price,
  high: price,
  low: price,
  close: price,
  volume: 0,
})
/** How far up something is on a logarithmic scale, from 0 to 1. */
const height = (price: number, { min, max }: { min: number; max: number }) =>
  Math.log(price / min) / Math.log(max / min)

describe('a logarithmic scale', () => {
  test('uses its height, also when a price went up 500 times', () => {
    const range = computePriceRangeForMode(
      [bar(100), bar(50_000)],
      'logarithmic',
    )
    expect(range.min).toBeGreaterThan(0)
    // Five percent of what is drawn on each side, whatever the prices are.
    expect(height(100, range)).toBeCloseTo(0.05 / 1.1, 6)
    expect(height(50_000, range)).toBeCloseTo(1.05 / 1.1, 6)
  })

  test('keeps the margins it was given', () => {
    const range = expandRangeForMargins(
      { min: 100, max: 50_000 },
      { top: 0.2, bottom: 0.1 },
      false,
      'logarithmic',
    )
    expect(height(100, range)).toBeCloseTo(0.1, 6)
    expect(height(50_000, range)).toBeCloseTo(0.8, 6)
  })

  test('falls back to plain padding where there is no logarithm', () => {
    const bars = [bar(0), bar(10)]
    expect(computePriceRangeForMode(bars, 'logarithmic')).toEqual(
      computePriceRangeForMode(bars, 'normal'),
    )
  })

  test('changes nothing for the other modes', () => {
    const margins = { top: 0.1, bottom: 0.1 }
    expect(expandRangeForMargins({ min: 10, max: 18 }, margins)).toEqual({
      min: 9,
      max: 19,
    })
  })
})
