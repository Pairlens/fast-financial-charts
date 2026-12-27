export const DirtyFlags = {
  NONE: 0,
  /** Bars, or how they are drawn: they go to the graphics card again. */
  GEOMETRY: 1 << 0,
  /** What lies over the bars: axis labels, lines, drawings, overlays. */
  OVERLAY: 1 << 1,
  /** The crosshair. */
  UI: 1 << 2,
  /** Values of indicators, on the chart and in their panes. */
  INDICATORS: 1 << 3,
  /** Where one looks, in time or in price. The bars are the same. */
  VIEWPORT: 1 << 4,
  /** A live tick: the last bar moved, and with it everything at its price. */
  LAST_BAR: 1 << 5,
  ALL: (1 << 6) - 1,
} as const

export type DirtyFlag = number

export const hasDirtyFlag = (flags: DirtyFlag, flag: DirtyFlag): boolean => {
  return (flags & flag) !== 0
}
