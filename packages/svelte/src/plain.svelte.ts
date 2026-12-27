// The chart keeps what it is given, reads it while it draws and sends some of
// it to its worker. Svelte's deep state is made of proxies: slow to read sixty
// times a second, and refused by a worker. So the chart gets plain copies, and
// reading them here is what makes `drawings[0].color = 'red'` arrive.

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

/** Svelte makes a proxy of a list, but none of a list that is one already. */
const isDeepState = (list: object): boolean => {
  const bars = $state(list)
  return new Set([list]).has(bars)
}

/**
 * Bars come by the ten thousand, so a list that is not deep state goes to the
 * chart as it is. That is what `$state.raw` is for.
 */
export const copySeries = <Series extends { bars: Array<object> }>(
  series: Array<Series>,
): Array<Series> =>
  // One by one, because `copy` would look into every bar.
  series.map(({ bars, ...others }) => ({
    ...copy(others),
    bars: isDeepState(bars) ? copy(bars) : bars,
  })) as unknown as Array<Series>
