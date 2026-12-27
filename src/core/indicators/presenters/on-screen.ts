import { findBarIndexByTs } from '../../data/binary-search'
import { computeNumericRange } from '../../data/scales'
import { visibleBarRange, viewportSpan } from '../../data/viewport-slicer'
import type {
  IndicatorPresenterContext,
  IndicatorValuePoint,
  NumericRange,
} from '../../../types'

type Values = Array<IndicatorValuePoint>

type OnScreenContext = Pick<
  IndicatorPresenterContext,
  'bars' | 'values' | 'viewport' | 'width'
>

/** Each array is looked at once: the values of an indicator are never edited. */
const inOrder = new WeakMap<Values, boolean>()

const isInOrder = (values: Values): boolean => {
  let known = inOrder.get(values)
  if (known === undefined) {
    known = values.every(
      (value, index) => index === 0 || values[index - 1].ts <= value.ts,
    )
    inOrder.set(values, known)
  }
  return known
}

/** Where the first value after a moment is. */
const firstAfter = (values: Values, ts: number): number => {
  let low = 0
  let high = values.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (values[middle].ts <= ts) {
      low = middle + 1
    } else {
      high = middle
    }
  }
  return low
}

/**
 * Goes through the values on screen, with the pixel their bar stands on and the
 * place of that bar in `bars`.
 *
 * It starts at the first bar on screen and stops after the last one, so a chart
 * costs what it shows and not what it holds. Values out of order are looked up
 * one by one.
 */
export const forEachOnScreen = (
  context: OnScreenContext,
  visit: (point: IndicatorValuePoint, x: number, index: number) => void,
): void => {
  const { bars, values, viewport, width } = context
  const { start, end } = visibleBarRange(viewport, bars.length)
  if (end < start) return

  const widthPerBar = width / viewportSpan(viewport)
  const xOf = (index: number) =>
    (index - viewport.startIndex + 0.5) * widthPerBar

  if (!isInOrder(values)) {
    for (const value of values) {
      const index = findBarIndexByTs(bars, value.ts)
      if (index >= start && index <= end) visit(value, xOf(index), index)
    }
    return
  }

  let index = start
  let at = start === 0 ? 0 : firstAfter(values, bars[start - 1].ts)
  for (; at < values.length; at += 1) {
    const value = values[at]
    // A value between two bars belongs to the later one, like everywhere else.
    while (index < bars.length - 1 && bars[index].ts < value.ts) index += 1
    if (index > end) return
    visit(value, xOf(index), index)
  }
}

const extents = new WeakMap<Values, Map<string, NumericRange | null>>()

const measure = (
  values: Values,
  fields: ReadonlyArray<string>,
): NumericRange | null => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const value of values) {
    for (const field of fields) {
      const numeric = Number(value[field])
      if (!Number.isFinite(numeric)) continue
      if (numeric < min) min = numeric
      if (numeric > max) max = numeric
    }
  }
  return min <= max ? { min, max } : null
}

/**
 * The scale of a pane: from the lowest to the highest of all values, so it
 * stands still while somebody scrolls. Measured once per answer.
 */
export const rangeOfValues = (
  values: Values,
  fields: ReadonlyArray<string>,
  fallback: NumericRange,
  options: { padding?: number; including?: ReadonlyArray<number> } = {},
): NumericRange => {
  let measured = extents.get(values)
  if (!measured) {
    measured = new Map()
    extents.set(values, measured)
  }

  const key = fields.join('\n')
  let extent = measured.get(key)
  if (extent === undefined) {
    extent = measure(values, fields)
    measured.set(key, extent)
  }

  const ends = [...(extent ? [extent.min, extent.max] : [])]
  if (options.including) ends.push(...options.including)
  return computeNumericRange(ends, fallback, options.padding)
}
