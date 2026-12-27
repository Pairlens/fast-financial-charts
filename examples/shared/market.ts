import type { ChartBar, TickUpdate } from '@pairlens/fast-financial-charts/types'

// A made-up market. In an app of your own this is the REST call for the bars
// that have closed and the socket for the trades that follow.

const HOUR = 3_600_000

/** The same numbers on every visit. */
const randomNumbers = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

export const loadBars = (count = 600): Array<ChartBar> => {
  const random = randomNumbers(7)
  const start = Math.floor(Date.now() / HOUR) * HOUR - (count - 1) * HOUR
  let price = 64_000
  return Array.from({ length: count }, (_, index) => {
    const open = price
    const drift = Math.sin(index / 40) * 60
    const close = open + (random() - 0.5) * 700 + drift
    price = close
    return {
      ts: start + index * HOUR,
      open,
      high: Math.max(open, close) + random() * 200,
      low: Math.min(open, close) - random() * 200,
      close,
      volume: 40 + random() * 160,
    }
  })
}

/** Calls with every trade. Returns how to stop that. */
export const listenToTrades = (
  seriesId: string,
  lastPrice: number,
  onTrade: (trade: TickUpdate) => void,
): (() => void) => {
  const random = randomNumbers(11)
  let price = lastPrice
  const timer = setInterval(() => {
    price += (random() - 0.5) * 40
    onTrade({ seriesId, ts: Date.now(), price, volume: random() })
  }, 100)
  return () => clearInterval(timer)
}

const PRICE = new Intl.NumberFormat('en', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatPrice = (price: number): string => PRICE.format(price)
