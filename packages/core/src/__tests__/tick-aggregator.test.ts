import { describe, expect, test } from 'bun:test'

import { applyTickToBars, barStartFor } from '../core/data/tick-aggregator'
import { makeBars } from './fixtures'

describe('tick aggregator', () => {
  test('updates last bar within same timeframe', () => {
    const bars = makeBars(5)
    const barsRef = bars
    const lastBefore = bars[bars.length - 1]
    const previousClose = lastBefore.close
    const previousVolume = lastBefore.volume

    const result = applyTickToBars(
      bars,
      {
        seriesId: 'BTC-USD',
        ts: lastBefore.ts + 30_000,
        price: lastBefore.close + 2,
        volume: 5,
      },
      '1m',
    )

    expect(result.appended).toBe(false)
    expect(result.changedIndex).toBe(4)
    expect(bars).toBe(barsRef)
    expect(bars).toHaveLength(5)
    expect(bars[4].close).toBe(previousClose + 2)
    expect(bars[4].volume).toBe(previousVolume + 5)
  })

  test('appends bar after timeframe rollover', () => {
    const bars = makeBars(5)
    const last = bars[bars.length - 1]

    const result = applyTickToBars(
      bars,
      {
        seriesId: 'BTC-USD',
        ts: last.ts + 61_000,
        price: last.close + 1,
        volume: 1,
      },
      '1m',
    )

    expect(result.appended).toBe(true)
    expect(bars).toHaveLength(6)
    expect(result.changedIndex).toBe(5)
  })
})

describe('the bar a tick belongs to', () => {
  const at = (iso: string): number => Date.parse(iso)

  test('after a gap it is the one of its own minute', () => {
    const bars = makeBars(5)
    const last = bars[4]
    const tick = (minutes: number) => {
      applyTickToBars(
        bars,
        { seriesId: 'A', ts: last.ts + minutes * 60_000 + 5_000, price: 1 },
        '1m',
      )
    }
    tick(30)
    tick(30)
    tick(31)

    expect(bars.slice(5).map((bar) => (bar.ts - last.ts) / 60_000)).toEqual([
      30, 31,
    ])
  })

  test('a month is as long as the calendar says', () => {
    const december = at('2026-12-01T00:00Z')
    expect(barStartFor(december, at('2026-12-31T23:59Z'), '1M')).toBe(december)
    expect(barStartFor(december, at('2027-01-01T00:00Z'), '1M')).toBe(
      at('2027-01-01T00:00Z'),
    )
    expect(
      barStartFor(at('2027-02-01T00:00Z'), at('2027-04-20T10:00Z'), '1M'),
    ).toBe(at('2027-04-01T00:00Z'))
  })

  test('a month that starts with the day in Hong Kong keeps doing so', () => {
    const january = at('2026-12-31T16:00Z')
    expect(barStartFor(january, at('2027-01-31T15:59Z'), '1M')).toBe(january)
    expect(barStartFor(january, at('2027-01-31T16:00Z'), '1M')).toBe(
      at('2027-01-31T16:00Z'),
    )
    expect(barStartFor(january, at('2027-03-31T17:00Z'), '1M')).toBe(
      at('2027-03-31T16:00Z'),
    )
  })

  test('a late tick still counts for the last bar', () => {
    const bars = makeBars(5)
    const result = applyTickToBars(
      bars,
      { seriesId: 'A', ts: bars[4].ts - 1, price: bars[4].close + 50 },
      '1m',
    )
    expect(result).toEqual({ appended: false, changedIndex: 4 })
    expect(bars[4].high).toBe(bars[4].close)
  })

  test('the bars of the host stay as they were', () => {
    const host = makeBars(3)
    const before = structuredClone(host)
    const bars = host.slice()
    applyTickToBars(
      bars,
      { seriesId: 'A', ts: host[2].ts + 1, price: 9_999, volume: 3 },
      '1m',
    )
    expect(bars[2].close).toBe(9_999)
    expect(host).toEqual(before)
  })
})
