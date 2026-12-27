import type { ChartBar } from '../../types'

/**
 * The chart's time axis: a row of slots, one per bar, that goes on after the
 * last bar and before the first one.
 *
 * A slot holds the time from its bar up to the next one, so a moment always has
 * a place: 13:25 is in the 13:00 bar of an hourly chart, a Saturday is in the
 * Friday of a stock. After the last bar the slots stand for the bars that are
 * still to come.
 */

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

/** How many of the newest intervals say what the usual one is. */
const INTERVALS_READ = 100

type Future =
  /** One bar after the other, the usual interval apart. */
  | { kind: 'even'; step: number }
  /** Bars of one or more calendar months. */
  | { kind: 'months'; months: number }
  /**
   * The last seven days again, week after week. What trades day and night comes
   * out even, what has sessions keeps its nights and its weekends.
   */
  | { kind: 'week'; from: number; count: number }

/** The last bar at or before a moment, or -1. */
const barAt = (
  bars: ReadonlyArray<{ ts: number }>,
  ts: number,
  from = 0,
): number => {
  let lo = from
  let hi = bars.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (bars[mid].ts <= ts) lo = mid + 1
    else hi = mid - 1
  }
  return hi < from ? -1 : hi
}

/** The interval most of the newest bars are apart, the shorter one in a draw. */
const usualInterval = (bars: Array<ChartBar>): number => {
  const seen = new Map<number, number>()
  let usual = 0
  let most = 0
  const first = Math.max(1, bars.length - INTERVALS_READ)
  for (let i = first; i < bars.length; i += 1) {
    const interval = bars[i].ts - bars[i - 1].ts
    if (interval <= 0) continue
    const times = (seen.get(interval) ?? 0) + 1
    seen.set(interval, times)
    if (times > most || (times === most && interval < usual)) {
      usual = interval
      most = times
    }
  }
  return usual
}

const readFuture = (bars: Array<ChartBar>): Future => {
  const step = usualInterval(bars)
  if (step >= 28 * DAY) {
    return { kind: 'months', months: Math.round(step / (30.4375 * DAY)) }
  }
  if (step > 0 && WEEK % step === 0) {
    const last = bars.length - 1
    const weekAgo = barAt(bars, bars[last].ts - WEEK)
    if (weekAgo >= 0) {
      return { kind: 'week', from: weekAgo + 1, count: last - weekAgo }
    }
  }
  return { kind: 'even', step }
}

const futures = new WeakMap<
  Array<ChartBar>,
  { length: number; lastTs: number; future: Future }
>()

/** Ticks append to the same array, so the answer is good until the next bar. */
const futureOf = (bars: Array<ChartBar>): Future => {
  const lastTs = bars[bars.length - 1].ts
  const known = futures.get(bars)
  if (known && known.length === bars.length && known.lastTs === lastTs) {
    return known.future
  }
  const future = readFuture(bars)
  futures.set(bars, { length: bars.length, lastTs, future })
  return future
}

const addMonths = (ts: number, months: number): number => {
  const date = new Date(ts)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const days = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate()
  date.setUTCDate(Math.min(day, days))
  return date.getTime()
}

/** What lies before the first loaded bar is unknown: the average distance. */
const averageInterval = (bars: Array<ChartBar>): number =>
  bars.length > 1
    ? (bars[bars.length - 1].ts - bars[0].ts) / (bars.length - 1)
    : 0

/** When the bar at a slot opens, also where there is none yet. */
export const timeAtSlot = (bars: Array<ChartBar>, slot: number): number => {
  if (bars.length === 0) return 0
  const last = bars.length - 1
  if (slot < 0) return bars[0].ts + slot * averageInterval(bars)
  if (slot <= last) return bars[Math.floor(slot)].ts

  const ahead = Math.floor(slot) - last
  const lastTs = bars[last].ts
  const future = futureOf(bars)
  switch (future.kind) {
    case 'even':
      return lastTs + ahead * future.step
    case 'months':
      return addMonths(lastTs, ahead * future.months)
    case 'week': {
      const weeks = Math.floor((ahead - 1) / future.count)
      const bar = bars[future.from + ((ahead - 1) % future.count)]
      return bar.ts + (weeks + 1) * WEEK
    }
  }
}

/**
 * The slot a moment is in. Whole, except before the first loaded bar: there an
 * anchor keeps its distance, so that a line through it keeps its angle.
 */
export const slotAtTime = (bars: Array<ChartBar>, ts: number): number => {
  if (bars.length === 0) return 0
  if (ts < bars[0].ts) {
    const interval = averageInterval(bars)
    return interval > 0 ? (ts - bars[0].ts) / interval : 0
  }
  const last = bars.length - 1
  const ahead = ts - bars[last].ts
  if (ahead <= 0) return barAt(bars, ts)

  const future = futureOf(bars)
  switch (future.kind) {
    case 'even':
      return future.step > 0 ? last + Math.floor(ahead / future.step) : last
    case 'months': {
      let slot = last + Math.floor(ahead / (future.months * 31 * DAY))
      while (timeAtSlot(bars, slot + 1) <= ts) slot += 1
      return slot
    }
    case 'week': {
      const weeks = Math.ceil(ahead / WEEK) - 1
      const bar = barAt(bars, ts - (weeks + 1) * WEEK, future.from)
      const passed = bar < 0 ? 0 : bar - future.from + 1
      return last + weeks * future.count + passed
    }
  }
}

/** The first slot that opens at or after a moment. */
export const firstSlotFrom = (bars: Array<ChartBar>, ts: number): number => {
  const slot = Math.max(0, Math.floor(slotAtTime(bars, ts)))
  return timeAtSlot(bars, slot) < ts ? slot + 1 : slot
}

/** The part of a list that lies between two moments, both included. */
export const betweenTimes = (
  items: ReadonlyArray<{ ts: number }>,
  from: number,
  to: number,
): { start: number; end: number } => {
  let start = barAt(items, from)
  if (start < 0 || items[start].ts < from) start += 1
  return { start, end: barAt(items, to) }
}
