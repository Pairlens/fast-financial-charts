import type { ChartBar, TickUpdate, Timeframe } from '../../types'

export const timeframeToMilliseconds = (timeframe: Timeframe): number => {
  switch (timeframe) {
    case '1m':
      return 60_000
    case '5m':
      return 300_000
    case '15m':
      return 900_000
    case '30m':
      return 1_800_000
    case '1h':
      return 3_600_000
    case '2h':
      return 7_200_000
    case '4h':
      return 14_400_000
    case '1d':
      return 86_400_000
    case '3d':
      return 259_200_000
    case '1w':
      return 604_800_000
    case '1M':
      // An average for labels and spacing. Where a month starts is a question
      // for the calendar: see barStartFor.
      return 2_592_000_000
    default:
      return 60_000
  }
}

export type TickAggregationResult = {
  changedIndex: number
  appended: boolean
}

const monthStart = (ts: number): number => {
  const date = new Date(ts)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
}

/**
 * The start of the bar a tick belongs to, counted from a bar that is there.
 *
 * Counted, not just "the next one": after an hour without trades, or without a
 * connection, the tick opens the bar of its own minute.
 */
export const barStartFor = (
  lastTs: number,
  tickTs: number,
  timeframe: Timeframe,
): number => {
  if (timeframe !== '1M') {
    const length = timeframeToMilliseconds(timeframe)
    return lastTs + Math.floor((tickTs - lastTs) / length) * length
  }

  // Months differ in length. An exchange that closes its days at another hour
  // than midnight UTC starts them that much before or after the first.
  const offset = lastTs - monthStart(lastTs + 15 * 86_400_000)
  return monthStart(tickTs - offset) + offset
}

/**
 * Put a trade into the bars. The array changes, the bars in it do not: a bar
 * may be the host's own object, so the one that moves is replaced by a new one.
 */
export const applyTickToBars = (
  bars: Array<ChartBar>,
  tick: TickUpdate,
  timeframe: Timeframe,
): TickAggregationResult => {
  const lastIndex = bars.length - 1
  const last = bars[lastIndex]
  const volume = tick.volume ?? 0

  // A tick from before the last bar still counts for it.
  const start =
    last && tick.ts > last.ts
      ? barStartFor(last.ts, tick.ts, timeframe)
      : (last?.ts ?? tick.ts)

  if (last && start === last.ts) {
    bars[lastIndex] = {
      ...last,
      high: Math.max(last.high, tick.price),
      low: Math.min(last.low, tick.price),
      close: tick.price,
      volume: last.volume + volume,
    }

    return {
      changedIndex: lastIndex,
      appended: false,
    }
  }

  bars.push({
    ts: start,
    open: tick.price,
    high: tick.price,
    low: tick.price,
    close: tick.price,
    volume,
  })

  return {
    changedIndex: bars.length - 1,
    appended: true,
  }
}
