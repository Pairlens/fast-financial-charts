'use client'

import { createContext, use, useSyncExternalStore } from 'react'

import type {
  Chart,
  ChartHudPayload,
  ChartSnapshotLite,
} from '@pairlens/fast-financial-charts'

/**
 * The chart, for everything drawn on top of it. `<FastFinancialChart>` gives it
 * to its children. For a toolbar that stands somewhere else, hand it on:
 *
 * ```tsx
 * const [chart, setChart] = useState<Chart | null>(null)
 *
 * {chart && <ChartContext value={chart}><Toolbar /></ChartContext>}
 * <FastFinancialChart ref={setChart} … />
 * ```
 */
export const ChartContext = createContext<Chart | null>(null)

/** The chart around this component. */
export const useChart = (): Chart => {
  const chart = use(ChartContext)
  if (!chart) {
    throw new Error(
      'useChart() needs a chart: use it inside <FastFinancialChart> or <ChartContext value={chart}>',
    )
  }
  return chart
}

/** What is under the pointer. Renders at most once per frame. */
export const useChartHud = (): ChartHudPayload => {
  const { hud } = useChart()
  return useSyncExternalStore(hud.subscribe, hud.get)
}

/**
 * What the chart shows, or the part of it that `select` takes. Renders when
 * that part has changed, so `useChartState((state) => state.activeTool)` keeps
 * still while somebody scrolls. Take a part as it is and do not build a new
 * list or object of it in `select`: that would be another one every time.
 */
export function useChartState(): ChartSnapshotLite
export function useChartState<Part>(
  select: (state: ChartSnapshotLite) => Part,
): Part
export function useChartState(
  select: (state: ChartSnapshotLite) => unknown = (state) => state,
): unknown {
  const { state } = useChart()
  return useSyncExternalStore(state.subscribe, () => select(state.get()))
}
