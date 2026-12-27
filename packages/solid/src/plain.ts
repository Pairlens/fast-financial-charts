import { deep } from 'solid-js'

// The chart keeps what it is given, reads it while it draws and sends some of
// it to its worker. A store is made of proxies: slow to read sixty times a
// second, and refused by a worker. `deep` gives what is behind them, follows
// every change in it, and leaves alone what is no store.

const isPlainObject = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** Without the stores in it, however deep in lists and objects they are. */
export const plain = <Value>(value: Value): Value => {
  if (typeof value !== 'object' || value === null) return value
  const behind = deep(value as Value & object)
  if (behind !== value) return behind
  if (Array.isArray(value)) return value.map(plain) as Value
  if (!isPlainObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, inside]) => [key, plain(inside)]),
  ) as Value
}

/** Bars come by the ten thousand, so nothing looks into every one of them. */
export const plainSeries = <Series extends { bars: Array<object> }>(
  series: Array<Series>,
): Array<Series> =>
  series.map(({ bars, ...others }) => ({
    ...plain(others),
    bars: deep(bars),
  })) as unknown as Array<Series>
