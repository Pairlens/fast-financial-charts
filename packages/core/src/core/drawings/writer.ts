import { slotAtTime } from '../data/time-axis'
import type { ChartBar, DrawingWords, LocaleConfig } from '../../types'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const ENGLISH: DrawingWords = {
  bars: (count) => (count === 1 ? '1 bar' : `${count} bars`),
  span: ({ days, hours, minutes, seconds }) =>
    [
      [days, 'd'],
      [hours, 'h'],
      [minutes, 'm'],
      [seconds, 's'],
    ]
      .filter(([count]) => count !== 0)
      .slice(0, 2)
      .map(([count, unit]) => `${count}${unit}`)
      .join(' ') || '0m',
  target: 'Target',
  stop: 'Stop',
  after: (span) => `after ${span}`,
  by: (time) => `by ${time}`,
  ratio: (ratio) => `${ratio} to 1`,
  vwapSince: (time) => `VWAP since ${time}`,
  neckline: 'Neckline',
}

/** Writes what a drawing says, the way the chart writes its axes. */
export type DrawingWriter = {
  words: DrawingWords
  price: (price: number) => string
  /** The same on the axis, with the decimals of the prices around it. */
  onAxis: (price: number) => string
  /** How far one price is from another, without a sign. */
  distance: (from: number, to: number) => string
  percent: (from: number, to: number, signed?: boolean) => string
  number: (value: number, digits: number) => string
  time: (ts: number) => string
  /** The time from one moment to another. */
  span: (from: number, to: number) => string
}

/** Enough decimals to tell two prices of this size apart. */
const digitsFor = (price: number): number => {
  const size = Math.abs(price)
  if (size === 0 || size >= 1) return 2
  return Math.min(12, 3 - Math.floor(Math.log10(size)))
}

const spanOf = (ms: number): Parameters<DrawingWords['span']>[0] => ({
  days: Math.floor(ms / DAY),
  hours: Math.floor((ms % DAY) / HOUR),
  minutes: Math.floor((ms % HOUR) / MINUTE),
  seconds: Math.floor((ms % MINUTE) / 1000),
})

const formats = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>()

/** Making one of these takes longer than a whole frame may. */
const remembered = <Format extends Intl.DateTimeFormat | Intl.NumberFormat>(
  key: string,
  make: () => Format,
): Format => {
  const format = (formats.get(key) as Format | undefined) ?? make()
  formats.set(key, format)
  return format
}

const DIGITS = /([.,])(\d+)(\D*)$/

/**
 * A distance with no more digits than the prices it lies between. A host that
 * gives small numbers more of them writes 882.0000 between 48,412.00 and
 * 49,294.00.
 */
const asExactAs = (price: string, distance: string): string => {
  const digits = DIGITS.exec(price)?.[2].length
  if (digits === undefined) return distance
  return distance.replace(DIGITS, (all, point: string, own: string, end) =>
    own.length > digits ? `${point}${own.slice(0, digits)}${end}` : all,
  )
}

export type DrawingWriterInput = {
  localization?: LocaleConfig
  pricePrecision?: number
  bars?: Array<ChartBar>
  /** The number the axis shows for a price, when that is no price. */
  toScale?: (price: number) => number
  isPercentScale?: boolean
}

export const createDrawingWriter = ({
  localization,
  pricePrecision,
  bars = [],
  toScale = (price) => price,
  isPercentScale = false,
}: DrawingWriterInput = {}): DrawingWriter => {
  const { locale, priceFormatter, timeFormatter } = localization ?? {}
  const words = { ...ENGLISH, ...localization?.drawingWords }

  const number = (value: number, digits: number): string =>
    remembered(
      `n|${locale}|${digits}`,
      () =>
        new Intl.NumberFormat(locale ?? 'en-US', {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
          useGrouping: false,
        }),
    ).format(value)

  const write = (value: number, size: number): string => {
    if (priceFormatter) return priceFormatter(value)
    if (isPercentScale) return `${number(value, 2)}%`
    return number(value, pricePrecision ?? digitsFor(size))
  }

  // A host may take its time to write a price, and it is the same ones again.
  const written = new Map<string, string>()
  const remember = (key: string, make: () => string): string => {
    const text = written.get(key) ?? make()
    if (written.size > 500) written.clear()
    written.set(key, text)
    return text
  }

  const isDaily =
    bars.length > 1 && bars[bars.length - 1].ts - bars[bars.length - 2].ts >= DAY

  return {
    words,
    number,
    price: (price) =>
      remember(`${price}`, () => write(toScale(price), price)),
    onAxis: (price) =>
      remember(`axis|${price}`, () => {
        const value = toScale(price)
        if (priceFormatter) return priceFormatter(value)
        if (!isPercentScale) return number(value, pricePrecision ?? 2)
        return `${value >= 0 ? '+' : ''}${number(value, 2)}%`
      }),
    distance: (from, to) =>
      remember(`${from}|${to}`, () => {
        const larger = Math.max(from, to)
        const text = write(Math.abs(toScale(to) - toScale(from)), larger)
        if (!priceFormatter) return text
        return asExactAs(write(toScale(larger), larger), text)
      }),
    percent: (from, to, signed = true) => {
      const change = from === 0 ? 0 : ((to - from) / Math.abs(from)) * 100
      const size = Math.abs(change)
      const sign = signed ? (change < 0 ? '-' : '+') : ''
      return `${sign}${number(size, size >= 1000 ? 0 : 2)}%`
    },
    time: (ts) =>
      timeFormatter
        ? timeFormatter(ts)
        : remembered(
            `t|${locale}|${isDaily}`,
            () =>
              new Intl.DateTimeFormat(locale, {
                day: 'numeric',
                month: 'short',
                ...(isDaily
                  ? { year: 'numeric' }
                  : { hour: '2-digit', minute: '2-digit', hour12: false }),
              }),
          ).format(ts),
    span: (from, to) => words.span(spanOf(Math.abs(to - from))),
  }
}

/** Bars from one moment to another, those that are still to come included. */
export const barsApart = (
  bars: Array<ChartBar>,
  from: number,
  to: number,
): number =>
  bars.length === 0
    ? 0
    : Math.abs(Math.round(slotAtTime(bars, to) - slotAtTime(bars, from)))
