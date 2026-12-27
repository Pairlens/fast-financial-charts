import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  omit,
  onFlush,
  onSettled,
} from 'solid-js'
import { createChart, diffOptions } from '@pairlens/fast-financial-charts'

import { ChartContext } from './chart-context'
import { ContextMenu, Hud, TopBar } from './overlays'
import { plain, plainSeries } from './plain'
import type { JSX } from '@solidjs/web'
import type { Accessor, Element } from 'solid-js'
import type {
  Chart,
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartOptions,
  ChartSnapshotLite,
} from '@pairlens/fast-financial-charts'

export type FastFinancialChartProps = ChartOptions & {
  /** The chart itself, for prices as they come in and all it can be asked. */
  ref?: JSX.Ref<Chart>
  class?: JSX.ClassValue
  style?: JSX.CSSProperties | string
  /**
   * The chart is there. What it returns is called before the chart goes, like
   * the clean-up of an effect.
   */
  onReady?: (chart: Chart) => void | (() => void)
  /** What is under the pointer, in the top right corner of the plot. */
  renderHud?: (hud: Accessor<ChartHudPayload>) => Element
  /** In the top left corner. Gets what the chart shows. */
  renderTopBar?: (state: Accessor<ChartSnapshotLite>) => Element
  /** Where somebody right-clicked. Closes with a press elsewhere and Escape. */
  renderContextMenu?: (
    at: Accessor<ChartContextMenuPayload>,
    close: () => void,
  ) => Element
  /**
   * Anything else to lay over the chart, which is there when they are made:
   * `useChart`, `useChartHud` and `useChartState` work in them.
   */
  children?: Element
}

const give = (ref: JSX.Ref<Chart>, chart: Chart): void => {
  if (typeof ref === 'function') ref(chart)
  else if (Array.isArray(ref)) for (const one of ref) give(one, chart)
}

/** A chart that fills its element: give that a height. */
export const FastFinancialChart = (props: FastFinancialChartProps): Element => {
  let host!: HTMLDivElement
  let mounted: { chart: Chart; options: ChartOptions } | undefined
  const [chart, setChart] = createSignal<Chart>()

  // Each by itself, so that scrolling does not go through the bars again.
  const series = createMemo(() => plainSeries(props.series))
  const customSeries = createMemo(
    () => props.customSeries && plainSeries(props.customSeries),
  )
  const others = omit(
    props,
    'ref',
    'class',
    'style',
    'children',
    'onReady',
    'renderHud',
    'renderTopBar',
    'renderContextMenu',
    'series',
    'customSeries',
    'plugins',
  )

  // With a new bar the chart scrolls along and tells of it at once, which here
  // is in the middle of an effect. Whoever hears of it writes signals, so it is
  // told when that effect is through.
  let isChanging = false
  const callbacks: Record<string, (...said: Array<never>) => void> = {}
  const callback = (name: string) =>
    (callbacks[name] ??= (...said) => {
      const tell = () =>
        (props as unknown as typeof callbacks)[name]?.(...said)
      if (isChanging) onFlush(tell)
      else tell()
    })
  const withCallbacks = <Given extends object>(given: Given): Given =>
    Object.fromEntries(
      Object.entries(given).map(([name, value]) => [
        name,
        typeof value === 'function' ? callback(name) : value,
      ]),
    ) as Given

  const options = createMemo<ChartOptions>(() => ({
    ...withCallbacks(plain({ ...others })),
    plugins: props.plugins,
    series: series(),
    customSeries: customSeries(),
  }))

  onSettled(() => {
    const given = options()
    const made = createChart(host, given)
    mounted = { chart: made, options: given }
    setChart(made)
    give(props.ref, made)
    const cleanUp = props.onReady?.(made)
    return () => {
      cleanUp?.()
      made.destroy()
      mounted = undefined
    }
  })

  createEffect(options, (next) => {
    if (!mounted || mounted.options === next) return
    const patch = diffOptions(mounted.options, next)
    mounted.options = next
    if (!patch) return
    isChanging = true
    try {
      mounted.chart.setOptions(patch)
    } finally {
      isChanging = false
    }
  })

  return (
    <div class={props.class} style={props.style}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div ref={host} style={{ width: '100%', height: '100%' }} />
        <Show when={chart()} keyed>
          {(chart) => (
            <ChartContext value={chart}>
              <Show when={props.renderTopBar} keyed>
                {(render) => <TopBar render={render} />}
              </Show>
              <Show when={props.renderHud} keyed>
                {(render) => <Hud render={render} />}
              </Show>
              <Show when={props.renderContextMenu} keyed>
                {(render) => <ContextMenu render={render} theme={props.theme} />}
              </Show>
              {props.children}
            </ChartContext>
          )}
        </Show>
      </div>
    </div>
  )
}
