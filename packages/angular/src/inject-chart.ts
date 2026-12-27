import { InjectionToken, effect, inject, signal } from '@angular/core'
import type { Signal } from '@angular/core'
import type {
  Chart,
  ChartHudPayload,
  ChartSnapshotLite,
  ChartSource,
} from '@pairlens/fast-financial-charts'

/** The chart of the `<fast-financial-chart>` around, once it is on the page. */
export const AROUND = new InjectionToken<Signal<Chart | undefined>>('chart')

/**
 * The chart around this component or directive. What stands inside
 * `<fast-financial-chart>` is made before the chart is, so there is `undefined`
 * at first, and on a server always.
 */
export const injectChart = (): Signal<Chart | undefined> => {
  const chart = inject(AROUND, { optional: true })
  if (!chart) {
    throw new Error(
      'injectChart() needs a chart: use it inside <fast-financial-chart>',
    )
  }
  return chart
}

const live = <Value>(
  chart: Signal<Chart | undefined>,
  sourceOf: (chart: Chart) => ChartSource<Value>,
): Signal<Value | undefined> => {
  const value = signal<Value | undefined>(undefined)
  effect((onCleanup) => {
    const made = chart()
    const source = made && sourceOf(made)
    const take = () => value.set(source?.get())
    take()
    if (source) onCleanup(source.subscribe(take))
  })
  return value.asReadonly()
}

/**
 * What is under the pointer, new at most once per frame. Without a chart to ask
 * it takes the one around this component.
 */
export const injectChartHud = (
  chart: Signal<Chart | undefined> = injectChart(),
): Signal<ChartHudPayload | undefined> => live(chart, ({ hud }) => hud)

/**
 * What the chart shows: its window, indicators, drawings and tool. Its parts
 * stay the same object until they change, so a `computed` of one of them keeps
 * still while somebody scrolls.
 */
export const injectChartState = (
  chart: Signal<Chart | undefined> = injectChart(),
): Signal<ChartSnapshotLite | undefined> => live(chart, ({ state }) => state)
