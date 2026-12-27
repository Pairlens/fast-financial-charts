import { computed, isProxy } from 'vue'
import type { ComputedRef } from 'vue'

// The chart keeps what it is given, reads it while it draws and sends some of
// it to its worker. What comes out of a `ref` or `reactive` is made of proxies:
// slow to read sixty times a second, and refused by a worker. So the chart gets
// plain copies, and reading them here is what makes `drawings.value[0].color =
// 'red'` arrive.

const isPlainObject = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * Lists and simple objects, all the way down. Everything else stays what it is:
 * functions, and whatever was made by a class.
 */
export const copy = <Value>(value: Value): Value => {
  if (typeof value !== 'object' || value === null) return value
  if (Array.isArray(value)) return value.map(copy) as Value
  if (!isPlainObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, inside]) => [key, copy(inside)]),
  ) as Value
}

const copies = new WeakMap<object, ComputedRef<Array<object>>>()

/**
 * Bars come by the ten thousand, so a list that Vue does not look into goes to
 * the chart as it is. That is what `shallowRef` is for. One that is reactive is
 * copied when something in it changes, and not each time a page renders.
 */
const copyBars = (bars: Array<object>): Array<object> => {
  if (!isProxy(bars)) return bars
  const known = copies.get(bars)
  if (known) return known.value
  const made = computed(() => copy(bars))
  copies.set(bars, made)
  return made.value
}

export const copySeries = <Series extends { bars: Array<object> }>(
  series: Array<Series>,
): Array<Series> =>
  // One by one, because `copy` would look into every bar.
  series.map(({ bars, ...others }) => ({
    ...copy(others),
    bars: copyBars(bars),
  })) as unknown as Array<Series>
