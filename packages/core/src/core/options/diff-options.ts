import { sameContent } from './same-content'
import type { ChartOptions } from '../../types'

type WithBars = { id: string; bars: ReadonlyArray<unknown> }

/**
 * Of the bars only whether it is the same list: there may be tens of thousands,
 * and a host that has new ones makes a new list of them.
 */
export const sameSeries = (a: WithBars, b: WithBars): boolean =>
  a.bars === b.bars &&
  sameContent({ ...a, bars: undefined }, { ...b, bars: undefined })

const sameList = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (!Array.isArray(a) || !Array.isArray(b)) return false
  return (
    a.length === b.length &&
    a.every((item: WithBars, index) => sameSeries(item, b[index] as WithBars))
  )
}

const sameOption = (key: string, a: unknown, b: unknown): boolean =>
  key === 'series' || key === 'customSeries'
    ? sameList(a, b)
    : sameContent(a, b)

/**
 * What to give `chart.setOptions` to get from one set of options to the next,
 * or null when they say the same. For whoever writes a component around a
 * chart: components are rendered often, with new lists and objects that say
 * what the old ones did, and none of that may undo what somebody has drawn.
 */
export const diffChartOptions = (
  before: Partial<ChartOptions>,
  now: Partial<ChartOptions>,
): Partial<ChartOptions> | null => {
  const old = before as Record<string, unknown>
  const next = now as Record<string, unknown>
  const patch: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    if (!sameOption(key, old[key], next[key])) patch[key] = next[key]
  }
  return Object.keys(patch).length > 0 ? patch : null
}
