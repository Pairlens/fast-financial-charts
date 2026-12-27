import type { FastFinancialChartProps } from '../../types'
import type { ChartStore } from './chart-store'

/** What the parts of a chart get from the engine that holds them together. */
export type ChartHost = {
  readonly store: ChartStore
  /** The props as they are now. */
  readonly props: () => FastFinancialChartProps
  /** Something changed: draw it with the next frame. See `DirtyFlags`. */
  readonly markDirty: (flags: number) => void
}
