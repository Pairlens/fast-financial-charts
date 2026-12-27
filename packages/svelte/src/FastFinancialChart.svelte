<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'
  import type {
    Chart,
    ChartContextMenuPayload,
    ChartHudPayload,
    ChartOptions,
    ChartSnapshotLite,
  } from '@pairlens/fast-financial-charts'

  /**
   * Can be bound: `chart`, and what the chart changes too, which is `drawings`,
   * `indicators`, `viewport` and `activeTool`. Keep bars in `$state.raw`, they
   * go to the chart as they are then.
   */
  export type FastFinancialChartProps = ChartOptions & {
    /** The chart itself, for prices as they come in and all it can be asked. */
    chart?: Chart | null
    class?: ClassValue
    style?: string
    /**
     * The chart is there. What it returns is called before the chart goes, like
     * the clean-up of an effect.
     */
    onReady?: (chart: Chart) => void | (() => void)
    /** What is under the pointer, in the top right corner of the plot. */
    hud?: Snippet<[hud: ChartHudPayload]>
    /** In the top left corner. Gets what the chart shows. */
    topBar?: Snippet<[state: ChartSnapshotLite]>
    /** Where somebody right-clicked. Closes with a press elsewhere and Escape. */
    contextMenu?: Snippet<[at: ChartContextMenuPayload, close: () => void]>
    /**
     * Anything else to lay over the chart, which is there when they start:
     * `useChart`, `useChartHud` and `useChartState` work in them.
     */
    children?: Snippet
  }
</script>

<!--
@component
A chart that fills its element: give that a height.

```svelte
<FastFinancialChart class="chart" {series} timeframe="1h" bind:drawings />
```
-->
<script lang="ts">
  import { untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import { createChart, diffOptions } from '@pairlens/fast-financial-charts'
  import { provideChart } from './chart-context.js'
  import ContextMenu from './ContextMenu.svelte'
  import Hud from './Hud.svelte'
  import { copy, copySeries } from './plain.svelte.js'
  import TopBar from './TopBar.svelte'

  let {
    chart = $bindable(null),
    drawings = $bindable(),
    indicators = $bindable(),
    viewport = $bindable(),
    activeTool = $bindable(),
    series,
    customSeries,
    plugins,
    class: className,
    style,
    onReady,
    hud,
    topBar,
    contextMenu,
    children,
    ...others
  }: FastFinancialChartProps = $props()

  // Each by itself, so that scrolling does not copy the bars again.
  const plainSeries = $derived(copySeries(series))
  const plainCustomSeries = $derived(customSeries && copySeries(customSeries))
  const plainOthers = $derived(copy({ ...others }))

  /** What the chart changes goes into what is bound, and then to the host. */
  const callbacks: Partial<ChartOptions> = {
    onDrawingsChange: (next, reason) => {
      drawings = next
      others.onDrawingsChange?.(next, reason)
    },
    onIndicatorsChange: (next) => {
      indicators = next
      others.onIndicatorsChange?.(next)
    },
    onViewportChange: (next) => {
      viewport = next
      others.onViewportChange?.(next)
    },
    onActiveToolChange: (next) => {
      activeTool = next
      others.onActiveToolChange?.(next)
    },
  }

  const options = $derived<ChartOptions>({
    ...plainOthers,
    ...callbacks,
    plugins,
    series: plainSeries,
    customSeries: plainCustomSeries,
    drawings: copy(drawings),
    indicators: copy(indicators),
    viewport: copy(viewport),
    activeTool,
  })

  let made = $state.raw<Chart | null>(null)
  let given: ChartOptions

  provideChart(() => made!)

  const mount: Attachment<HTMLDivElement> = (host) =>
    // Made once. What changes later is the work of the effect below.
    untrack(() => {
      given = options
      const mounted = createChart(host, given)
      made = mounted
      chart = mounted
      const cleanUp = onReady?.(mounted)
      return () => {
        cleanUp?.()
        mounted.destroy()
        chart = null
      }
    })

  $effect(() => {
    const next = options
    if (!made || next === given) return
    const patch = diffOptions(given, next)
    given = next
    if (patch) made.setOptions(patch)
  })
</script>

<div class={className} {style}>
  <div class="plot">
    <div class="host" {@attach mount}></div>
    {#if made}
      {#if topBar}<TopBar content={topBar} />{/if}
      {#if hud}<Hud content={hud} />{/if}
      {#if contextMenu}
        <ContextMenu content={contextMenu} theme={others.theme} />
      {/if}
      {@render children?.()}
    {/if}
  </div>
</div>

<style>
  .plot {
    position: relative;
  }

  .plot,
  .host {
    width: 100%;
    height: 100%;
  }
</style>
