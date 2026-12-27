# Fast Financial Charts for Svelte

WebGL2 candlestick charts as a Svelte component: 91 indicators, 42 drawing tools, 16 chart types and live prices. For Svelte 5, with runes and snippets. Free and MIT licensed.

[Live demo](https://pairlens.finance/charts#play) · [Every option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) · [Example app](https://github.com/Pairlens/fast-financial-charts/tree/main/examples/svelte) · [Star it on GitHub](https://github.com/Pairlens/fast-financial-charts)

```bash
npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-svelte
```

The first package is the chart and knows nothing of Svelte. This one is the component around it, about 2 kB.

```svelte
<script lang="ts">
  import { FastFinancialChart } from '@pairlens/fast-financial-charts-svelte'
  import type { Chart, ChartBar } from '@pairlens/fast-financial-charts'

  let { bars }: { bars: Array<ChartBar> } = $props()
  let chart = $state.raw<Chart | null>(null)

  // Trades go straight to the chart: nothing on the page runs for a price.
  $effect(() => {
    if (chart) return listenToTrades('BTC-USD', chart.applyTick)
  })
</script>

<!-- It fills its element, so give that a height. -->
<FastFinancialChart
  bind:chart
  style="height: 420px"
  series={[{ id: 'BTC-USD', bars }]}
  timeframe="1h"
  indicators={[{ type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } }]}
/>
```

`listenToTrades` stands for your own feed. It returns how to stop.

## Props

Every [option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) is a prop with the same name. When something you pass changes, the component tells the chart what is different and nothing else.

On top of those:

| Prop | What it is |
| --- | --- |
| `bind:chart` | The [`Chart`](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#the-chart) itself, for prices and everything it can be asked |
| `onReady(chart)` | The same, once. May return a clean-up, like an effect |
| `class`, `style` | For the element around the chart |
| `hud(hud)` | Snippet with what is under the pointer, in the top right corner of the plot |
| `topBar(state)` | Snippet in the top left corner, with what the chart shows |
| `contextMenu(at, close)` | Snippet where somebody right-clicked. A press elsewhere and Escape close it |
| `children` | Anything else to lay over the chart |

## What can be bound

People draw, scroll and pick tools, so the chart changes `drawings`, `indicators`, `viewport` and `activeTool` too. Bind the ones you want to keep:

```svelte
<FastFinancialChart bind:drawings bind:activeTool … />
```

Leave them out and the chart keeps them itself.

**Keep bars in `$state.raw`.** They go to the chart as they are then. Thousands of bars in `$state` work too, changed in place or not, but have to be copied out of their proxies each time.

## Your own things on top

Components inside the chart can ask it. They start when the chart is there:

```svelte
<!-- Toolbar.svelte -->
<script lang="ts">
  import { useChart, useChartState } from '@pairlens/fast-financial-charts-svelte'

  const chart = useChart()
  const state = useChartState()
</script>

<button
  aria-pressed={state.current.activeTool === 'line'}
  onclick={() => chart.setOptions({ activeTool: 'line' })}
>
  Trend line
</button>
```

```svelte
<FastFinancialChart {...options}>
  <Toolbar />

  {#snippet hud({ hoveredBar })}
    {#if hoveredBar}<p>{hoveredBar.close}</p>{/if}
  {/snippet}

  {#snippet contextMenu(at, close)}
    <Menu bar={at.nearestBar} {close} />
  {/snippet}
</FastFinancialChart>
```

| Function | Answers |
| --- | --- |
| `useChart()` | The `Chart` |
| `useChartState(chart?)` | `{ current }` with what the chart shows: window, indicators, drawings, tool, undo |
| `useChartHud(chart?)` | `{ current }` with the candle, drawing or custom bar under the pointer |

Call them while a component starts, like `getContext`. Outside the chart, pass the chart you have bound.

## SvelteKit and server rendering

The component renders an empty box of the right size on the server. The chart is made when the page is in the browser. Nothing has to be wrapped in `{#if browser}`.

## Depth chart

```svelte
<script lang="ts">
  import { DepthChart } from '@pairlens/fast-financial-charts-svelte'
</script>

<DepthChart style="height: 240px" data={{ bids, asks }} />
```
