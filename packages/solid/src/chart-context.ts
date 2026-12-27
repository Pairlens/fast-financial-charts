import { createContext, createSignal, onSettled, useContext } from 'solid-js'
import type { Accessor } from 'solid-js'
import type {
  Chart,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartSource,
} from '@pairlens/fast-financial-charts'

/**
 * The chart, for everything drawn on top of it. `<FastFinancialChart>` gives it
 * to its children. For a toolbar that stands somewhere else, hand it on:
 *
 * ```tsx
 * const [chart, setChart] = createSignal<Chart>()
 *
 * <Show when={chart()} keyed>
 *   {(chart) => <ChartContext value={chart}><Toolbar /></ChartContext>}
 * </Show>
 * <FastFinancialChart ref={setChart} … />
 * ```
 */
export const ChartContext = createContext<Chart>()

/** The chart around this component. Throws when there is none. */
export const useChart = (): Chart => useContext(ChartContext)

const live = <Value extends object>(
  source: ChartSource<Value>,
): Accessor<Value> => {
  const [value, setValue] = createSignal<Value>(
    source.get() as Exclude<Value, Function>,
  )
  onSettled(() => {
    const take = () => setValue(() => source.get())
    // It may have changed since this component was made.
    take()
    return source.subscribe(take)
  })
  return value
}

/** What is under the pointer, new at most once per frame. */
export const useChartHud = (): Accessor<ChartHudPayload> => live(useChart().hud)

/**
 * What the chart shows: its window, indicators, drawings and tool. Its parts
 * stay the same object until they change, so a memo of one of them keeps still
 * while somebody scrolls.
 */
export const useChartState = (): Accessor<ChartSnapshotLite> =>
  live(useChart().state)
