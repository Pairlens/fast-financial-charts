// What the pages of all frameworks begin with and can be asked to do.

import type {
  Chart,
  ChartBar,
  ChartViewport,
  DrawingObject,
  IndicatorInstanceInput,
} from '@pairlens/fast-financial-charts'
import type { DepthChartData } from '@pairlens/fast-financial-charts/depth-chart'

export const HOUR = 3_600_000
export const START = Date.UTC(2026, 0, 5)

export const barAt = (index: number): ChartBar => {
  const open = 100 + Math.sin(index / 9) * 10
  const close = 100 + Math.sin((index + 1) / 9) * 10
  return {
    ts: START + index * HOUR,
    open,
    high: Math.max(open, close) + 1,
    low: Math.min(open, close) - 1,
    close,
    volume: 10 + (index % 7),
  }
}

export const firstBars = (): Array<ChartBar> =>
  Array.from({ length: 200 }, (_, index) => barAt(index))

export const firstDrawings = (): Array<DrawingObject> => [
  {
    id: 'level',
    type: 'hline',
    price: 100,
    color: '#00ff00',
    lineWidth: 1,
    visible: true,
  },
]

export const firstIndicators = (): Array<IndicatorInstanceInput> => [
  { id: 'average', type: 'EMA', seriesId: 'A', params: { period: 5 } },
]

export const depthAt = (price: number): DepthChartData => ({
  bids: [1, 2, 3].map((step) => ({ price: price - step, size: step })),
  asks: [1, 2, 3].map((step) => ({ price: price + step, size: step })),
})

/** What a test finds under `window.page`. */
export type Page = {
  /** The chart as the page got it, by a `ref` or `bind:chart`. */
  chart: () => Chart | null | undefined
  /** What `onReady` and its clean-up have said. */
  log: Array<string>
  /** One more bar in the list the page holds. */
  addBar: () => void
  /** Another colour for the drawing the page holds. */
  paint: (color: string) => void
  drawings: () => Array<DrawingObject>
  viewport: () => ChartViewport | undefined
  look: (viewport: ChartViewport) => void
  /** The page renders again, for nothing the chart has to do with. */
  again: () => void
  show: (isShown: boolean) => void
  moveBook: (price: number) => void
  /** How often the component around the chart has rendered: React, Vue, Angular. */
  renders?: () => number
  /** Another chart, inside <Activity> or <KeepAlive>: React and Vue. */
  setActivity?: (mode: 'visible' | 'hidden' | null) => void
  second?: () => Chart | null | undefined
}

declare global {
  interface Window {
    page: Page
  }
}
