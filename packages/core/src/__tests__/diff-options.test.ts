import { describe, expect, test } from 'bun:test'

import { diffOptions } from '../core/options/diff-options'
import { sameContent } from '../core/options/same-content'
import { makeBars } from './fixtures'
import type { ChartOptions } from '../types'

describe('sameContent', () => {
  test('looks into lists and plain objects', () => {
    expect(sameContent([{ a: [1, 2] }], [{ a: [1, 2] }])).toBe(true)
    expect(sameContent([{ a: [1, 2] }], [{ a: [1, 3] }])).toBe(false)
    expect(sameContent([1], [1, 2])).toBe(false)
    expect(sameContent({ 0: 1 }, [1])).toBe(false)
    expect(sameContent([1], { 0: 1 })).toBe(false)
    expect(sameContent(Number.NaN, Number.NaN)).toBe(true)
  })

  test('undefined is left out', () => {
    expect(sameContent({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(sameContent({ a: 1 }, { a: 1, b: undefined })).toBe(true)
    expect(sameContent({ a: 1 }, { a: 1, b: null })).toBe(false)
  })

  test('anything else is only itself', () => {
    const format = () => ''
    expect(sameContent({ format }, { format })).toBe(true)
    expect(sameContent({ format }, { format: () => '' })).toBe(false)
    expect(sameContent(new Date(0), new Date(0))).toBe(false)
  })
})

describe('diffOptions', () => {
  const bars = makeBars(10)

  test('nothing new in new objects is null', () => {
    const written = () => ({
      series: [{ id: 'BTC', bars, priceLines: [{ price: 1, color: '#fff' }] }],
      timeframe: '1h' as const,
      indicators: [
        { type: 'EMA' as const, seriesId: 'BTC', params: { length: 20 } },
      ],
      theme: { background: '#000' },
    })
    expect(diffOptions(written(), written())).toBeNull()
  })

  test('has what changed, and undefined for what is gone', () => {
    expect(
      diffOptions<ChartOptions>(
        { chartType: 'line', theme: { grid: '#111' }, timeframe: '1h' },
        { theme: { grid: '#222' }, timeframe: '1h' },
      ),
    ).toEqual({ chartType: undefined, theme: { grid: '#222' } })
  })

  test('another list of bars is news, whatever is in it', () => {
    const before = { series: [{ id: 'BTC', bars }] }
    const now = { series: [{ id: 'BTC', bars: bars.slice() }] }
    expect(diffOptions(before, now)).toEqual(now)
  })
})
