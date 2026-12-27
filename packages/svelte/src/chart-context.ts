import { createContext } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'
import type {
  Chart,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartSource,
} from '@pairlens/fast-financial-charts'

const [getAround, setAround] = createContext<() => Chart>()

/** For everything inside `<FastFinancialChart>`, which is there once it is. */
export const provideChart: (chart: () => Chart) => void = setAround

/** The chart around this component. Call it while the component starts. */
export const useChart = (): Chart => getAround()()

/** Something of the chart that Svelte follows: read `current`. */
export type Live<Value> = { readonly current: Value }

const live = <Value>(source: ChartSource<Value>): Live<Value> => {
  const follow = createSubscriber(source.subscribe)
  return {
    get current() {
      follow()
      return source.get()
    },
  }
}

/**
 * What is under the pointer, new at most once per frame. Without a chart to ask
 * it takes the one around this component.
 */
export const useChartHud = (chart: Chart = useChart()): Live<ChartHudPayload> =>
  live(chart.hud)

/**
 * What the chart shows: its window, indicators, drawings and tool. Its parts
 * stay the same object until they change, so a `$derived` of one of them keeps
 * still while somebody scrolls.
 */
export const useChartState = (
  chart: Chart = useChart(),
): Live<ChartSnapshotLite> => live(chart.state)
