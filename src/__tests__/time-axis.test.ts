import { describe, expect, test } from 'bun:test'

import { createPriceProjection } from '../core/data/price-projection'
import {
  betweenTimes,
  firstSlotFrom,
  slotAtTime,
  timeAtSlot,
} from '../core/data/time-axis'
import { keepShape, toDrawingPoint, toXFromTs } from '../core/drawings/transforms'
import { ChartStore } from '../core/engine/chart-store'
import { computeTimeAxisTicks } from '../core/render/canvas2d/time-ticks'
import type { ChartBar, DrawingObject } from '../types'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const at = (iso: string): number => Date.parse(`${iso}Z`)

const barsAt = (times: Array<number>): Array<ChartBar> =>
  times.map((ts, index) => ({
    ts,
    open: 100 + index,
    high: 102 + index,
    low: 98 + index,
    close: 101 + index,
    volume: 10,
  }))

/** Day and night, like a coin. */
const evenBars = (count: number, step: number, from = at('2026-01-05T00:00')) =>
  barsAt(Array.from({ length: count }, (_, index) => from + index * step))

/** Hourly bars of a stock: 14:30 to 20:30 UTC, Monday to Friday. */
const sessionTimes = (from: string, days: number): Array<number> => {
  const times: Array<number> = []
  for (let day = 0; day < days; day += 1) {
    const open = at(`${from}T14:30`) + day * DAY
    const weekday = new Date(open).getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    for (let hour = 0; hour < 7; hour += 1) times.push(open + hour * HOUR)
  }
  return times
}

describe('the slots after the last bar', () => {
  test('of a coin are one bar apart, whatever is loaded', () => {
    for (const step of [MINUTE, 15 * MINUTE, HOUR, 4 * HOUR, DAY, 7 * DAY]) {
      for (const count of [2, 50, 400]) {
        const bars = evenBars(count, step)
        const last = bars[count - 1].ts
        for (const ahead of [1, 2, 7, 169, 500]) {
          const slot = count - 1 + ahead
          expect(timeAtSlot(bars, slot)).toBe(last + ahead * step)
          expect(slotAtTime(bars, last + ahead * step)).toBe(slot)
        }
      }
    }
  })

  test('of three days, which do not fit in a week, stay three days apart', () => {
    const bars = evenBars(60, 3 * DAY)
    expect(timeAtSlot(bars, 64)).toBe(bars[59].ts + 5 * 3 * DAY)
  })

  test('of a stock keep its nights and its weekends', () => {
    // Two weeks, up to Wednesday 14 January 16:30.
    const all = sessionTimes('2026-01-01', 60)
    const known = all.filter((ts) => ts <= at('2026-01-14T16:30'))
    const bars = barsAt(known)
    for (let ahead = 1; ahead < 120; ahead += 1) {
      const slot = known.length - 1 + ahead
      expect(timeAtSlot(bars, slot)).toBe(all[slot])
      expect(slotAtTime(bars, all[slot])).toBe(slot)
    }
    // A Saturday is in the last bar of Friday.
    const saturday = slotAtTime(bars, at('2026-01-17T12:00'))
    expect(timeAtSlot(bars, saturday)).toBe(at('2026-01-16T20:30'))
  })

  test('of months are months', () => {
    const months = (count: number) =>
      Array.from({ length: count }, (_, index) => Date.UTC(2024, index, 1))
    const bars = barsAt(months(30))
    const all = months(80)
    for (let slot = 30; slot < 80; slot += 1) {
      expect(timeAtSlot(bars, slot)).toBe(all[slot])
      expect(slotAtTime(bars, all[slot])).toBe(slot)
      expect(slotAtTime(bars, all[slot] - 1)).toBe(slot - 1)
    }
  })

  test('move on with a bar that was added to the same list', () => {
    const bars = evenBars(20, HOUR)
    expect(timeAtSlot(bars, 25)).toBe(bars[19].ts + 6 * HOUR)
    bars.push(...barsAt([bars[19].ts + 3 * HOUR]))
    expect(timeAtSlot(bars, 25)).toBe(bars[20].ts + 5 * HOUR)
  })

  test('of a single bar are that bar, nobody knows how long it is', () => {
    const bars = evenBars(1, HOUR)
    expect(timeAtSlot(bars, 9)).toBe(bars[0].ts)
    expect(slotAtTime(bars, bars[0].ts + DAY)).toBe(0)
  })
})

describe('the place of a moment', () => {
  test('is the bar that holds it', () => {
    const bars = evenBars(200, 4 * HOUR)
    expect(slotAtTime(bars, bars[90].ts)).toBe(90)
    expect(slotAtTime(bars, bars[90].ts + HOUR)).toBe(90)
    expect(slotAtTime(bars, bars[91].ts - 1)).toBe(90)
    expect(slotAtTime(bars, bars[199].ts + HOUR)).toBe(199)
  })

  test('keeps its distance before the first bar', () => {
    const bars = evenBars(100, HOUR)
    expect(slotAtTime(bars, bars[0].ts - 30 * MINUTE)).toBe(-0.5)
    expect(timeAtSlot(bars, -12)).toBe(bars[0].ts - 12 * HOUR)
  })

  test('the first slot from a moment is the bar that opens then or later', () => {
    const bars = barsAt(sessionTimes('2026-01-05', 5))
    expect(firstSlotFrom(bars, bars[3].ts)).toBe(3)
    expect(firstSlotFrom(bars, bars[3].ts + 1)).toBe(4)
    // Midnight belongs to the bar that opens the day.
    expect(firstSlotFrom(bars, at('2026-01-06T00:00'))).toBe(7)
    expect(firstSlotFrom(bars, bars[0].ts - DAY)).toBe(0)
  })

  test('a list is cut by time', () => {
    const items = [10, 20, 30, 40].map((ts) => ({ ts }))
    expect(betweenTimes(items, 20, 30)).toEqual({ start: 1, end: 2 })
    expect(betweenTimes(items, 11, 39)).toEqual({ start: 1, end: 2 })
    expect(betweenTimes(items, 0, 9)).toEqual({ start: 0, end: -1 })
    expect(betweenTimes(items, 41, 99)).toEqual({ start: 4, end: 3 })
    expect(betweenTimes([], 0, 9)).toEqual({ start: 0, end: -1 })
  })
})

describe('drawings', () => {
  const projection = createPriceProjection(
    { range: { min: 0, max: 200 }, mode: 'normal', basePrice: 0 },
    400,
  )

  test('can end after the last bar, and stay there when bars arrive', () => {
    const bars = evenBars(100, HOUR)
    const context = {
      bars,
      viewport: { startIndex: 60, endIndex: 139 },
      width: 800,
      projection,
    }
    const point = toDrawingPoint(705, 100, context, true)
    expect(point.ts).toBe(bars[99].ts + 31 * HOUR)
    // Nothing to snap to where there is no bar.
    expect(point.price).toBeCloseTo(150, 9)
    expect(toXFromTs(point.ts, context)).toBeCloseTo(705, 9)

    bars.push(...evenBars(20, HOUR, bars[99].ts + HOUR))
    expect(toXFromTs(point.ts, context)).toBeCloseTo(705, 9)
  })

  test('moved over a weekend keep their shape', () => {
    const bars = barsAt(sessionTimes('2026-01-05', 12))
    const slot = (index: number) => ({ ts: timeAtSlot(bars, index), price: 1 })
    const line = {
      id: 'a',
      type: 'line',
      points: [slot(20), slot(30)],
    } as unknown as DrawingObject
    const [from, to] = [slot(25), slot(39)]
    const shifted = {
      ...line,
      points: [20, 30].map((index) => ({
        ts: slot(index).ts + to.ts - from.ts,
        price: 5,
      })),
    } as unknown as DrawingObject

    const moved = keepShape(line, shifted, from, to, bars)
    expect('points' in moved && moved.points).toEqual([
      { ts: slot(34).ts, price: 5 },
      { ts: slot(44).ts, price: 5 },
    ])
  })
})

describe('the time axis', () => {
  test('goes on after the last bar', () => {
    const bars = evenBars(100, DAY, new Date(2026, 0, 1).getTime())
    const input = {
      bars,
      chartWidth: 1200,
      measureText: (text: string) => text.length * 6,
    }
    const ticks = computeTimeAxisTicks({
      ...input,
      viewport: { startIndex: 40, endIndex: 159 },
    })
    const ahead = ticks.filter((tick) => tick.index > 99)
    expect(ahead.map((tick) => tick.label)).toContain('May')
    for (const tick of ahead) {
      expect(tick.ts).toBe(bars[99].ts + (tick.index - 99) * DAY)
    }
  })
})

describe('new bars', () => {
  const storeWith = (viewport: { startIndex: number; endIndex: number }) => {
    const bars = evenBars(100, MINUTE)
    const store = new ChartStore({
      props: {
        series: [{ id: 'BTC', bars }],
        timeframe: '1m',
        timeScale: { rightOffset: 5 },
        indicators: [],
        drawings: [],
        activeTool: null,
        defaultViewport: undefined,
        viewport: undefined,
        chartType: undefined,
        compareMode: undefined,
        priceScaleMode: undefined,
        theme: undefined,
        performance: undefined,
        interaction: undefined,
        plugins: undefined,
      },
    })
    store.setViewport(viewport)
    const last = bars[99].ts
    return {
      store,
      tick: (minutes: number) =>
        store.applyTick({
          seriesId: 'BTC',
          ts: last + minutes * MINUTE,
          price: 100,
        }),
    }
  }

  test('are followed from where the chart rests, and from further ahead', () => {
    for (const viewport of [
      { startIndex: 45, endIndex: 104 },
      { startIndex: 70, endIndex: 129 },
      { startIndex: 40, endIndex: 99 },
    ]) {
      const { store, tick } = storeWith(viewport)
      tick(1)
      expect(store.getStateRef().viewport).toEqual({
        startIndex: viewport.startIndex + 1,
        endIndex: viewport.endIndex + 1,
      })
    }
  })

  test('do not pull somebody away from the past', () => {
    const viewport = { startIndex: 10, endIndex: 69 }
    const { store, tick } = storeWith(viewport)
    tick(1)
    expect(store.getStateRef().viewport).toEqual(viewport)
  })

  test('zooming goes no further ahead than the chart is, panning does', () => {
    const { store } = storeWith({ startIndex: 45, endIndex: 104 })
    store.setViewport({ startIndex: 5, endIndex: 144 }, 'here')
    expect(store.getStateRef().viewport.endIndex).toBe(104)
    store.setViewport({ startIndex: 60, endIndex: 119 })
    expect(store.getStateRef().viewport.endIndex).toBe(119)
    store.setViewport({ startIndex: 20, endIndex: 159 }, 'here')
    expect(store.getStateRef().viewport.endIndex).toBe(119)
  })
})
