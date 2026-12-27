import { inject, onScopeDispose, provide, shallowRef } from 'vue'
import type { InjectionKey, ShallowRef } from 'vue'
import type {
  Chart,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartSource,
} from '@pairlens/fast-financial-charts'

const AROUND: InjectionKey<Readonly<ShallowRef<Chart | null>>> = Symbol('chart')

/** For everything inside `<FastFinancialChart>`, which is there once it is. */
export const provideChart = (chart: Readonly<ShallowRef<Chart | null>>): void =>
  provide(AROUND, chart)

/** The chart around this component. Call it in `setup`, like `inject`. */
export const useChart = (): Chart => {
  const chart = inject(AROUND, null)?.value
  if (!chart) {
    throw new Error('useChart() needs a chart: use it inside <FastFinancialChart>')
  }
  return chart
}

const live = <Value>(source: ChartSource<Value>): Readonly<ShallowRef<Value>> => {
  const value = shallowRef(source.get())
  onScopeDispose(
    source.subscribe(() => {
      value.value = source.get()
    }),
  )
  return value
}

/**
 * What is under the pointer, new at most once per frame. Without a chart to ask
 * it takes the one around this component.
 */
export const useChartHud = (
  chart: Chart = useChart(),
): Readonly<ShallowRef<ChartHudPayload>> => live(chart.hud)

/**
 * What the chart shows: its window, indicators, drawings and tool. Its parts
 * stay the same object until they change, so a `computed` of one of them keeps
 * still while somebody scrolls.
 */
export const useChartState = (
  chart: Chart = useChart(),
): Readonly<ShallowRef<ChartSnapshotLite>> => live(chart.state)
