const isPlain = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * Whether two values say the same thing. Lists and plain objects are looked
 * into, and one that is `undefined` in there counts as left out. Anything else
 * is only the same as itself: functions, dates, typed arrays.
 */
export const sameContent = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (Array.isArray(a)) {
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameContent(item, b[index]))
    )
  }
  if (!isPlain(a) || !isPlain(b)) return false
  for (const key in a) {
    if (!sameContent(a[key], b[key])) return false
  }
  for (const key in b) {
    if (!(key in a) && b[key] !== undefined) return false
  }
  return true
}
