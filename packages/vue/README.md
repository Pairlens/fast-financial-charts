# Fast Financial Charts for Vue

WebGL2 candlestick charts as a Vue component: 91 indicators, 42 drawing tools, 16 chart types and live prices. For Vue 3.5 and newer, with `v-model` and slots. Free and MIT licensed.

[Live demo](https://pairlens.finance/charts#play) · [Every option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) · [Example app](https://github.com/Pairlens/fast-financial-charts/tree/main/examples/vue) · [Star it on GitHub](https://github.com/Pairlens/fast-financial-charts)

```bash
npm i @pairlens/fast-financial-charts @pairlens/fast-financial-charts-vue
```

The first package is the chart and knows nothing of Vue. This one is the component around it, about 2 kB.

```vue
<script setup lang="ts">
import { FastFinancialChart } from '@pairlens/fast-financial-charts-vue'
import type { Chart, ChartBar } from '@pairlens/fast-financial-charts'

defineProps<{ bars: Array<ChartBar> }>()

// Trades go straight to the chart: nothing on the page renders for a price.
const listen = (chart: Chart, onCleanup: (stop: () => void) => void) =>
  onCleanup(listenToTrades('BTC-USD', chart.applyTick))
</script>

<template>
  <!-- It fills its element, so give that a height. -->
  <FastFinancialChart
    style="height: 420px"
    :series="[{ id: 'BTC-USD', bars }]"
    timeframe="1h"
    :indicators="[{ type: 'EMA', seriesId: 'BTC-USD', params: { period: 21 } }]"
    @ready="listen"
  />
</template>
```

`listenToTrades` stands for your own feed. It returns how to stop.

## Props and events

Every [option of the chart](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md) is a prop with the same name, and every callback an event: `onDrawingsChange` is `@drawings-change`. When something you pass changes, the component tells the chart what is different and nothing else. `class`, `style` and other attributes go to the element around the chart.

On top of those:

| Event | What it is |
| --- | --- |
| `@ready(chart, onCleanup)` | The [`Chart`](https://github.com/Pairlens/fast-financial-charts/blob/main/docs/API.md#the-chart) itself, once, for prices and everything it can be asked. What `onCleanup` is given runs before the chart goes, as in a `watch` |

| Slot | What it is |
| --- | --- |
| `#hud="hud"` | What is under the pointer, in the top right corner of the plot |
| `#top-bar="state"` | In the top left corner, with what the chart shows |
| `#context-menu="{ at, close }"` | Where somebody right-clicked. A press elsewhere and Escape close it |
| default | Anything else to lay over the chart |

A template ref has the chart too, from `onMounted` on:

```ts
const view = useTemplateRef('view')
const showAll = () => view.value?.chart?.fitContent()
```

## `v-model`

People draw, scroll and pick tools, so the chart changes `drawings`, `indicators`, `viewport` and `activeTool` too. Bind the ones you want to keep:

```vue
<FastFinancialChart v-model:drawings="drawings" v-model:active-tool="tool" … />
```

Leave them out and the chart keeps them itself.

**Keep bars in `shallowRef`.** They go to the chart as they are then. Thousands of bars in a `ref` work too, changed in place or not, but have to be copied out of their proxies with every change.

## Your own things on top

Components inside the chart can ask it. They are set up when the chart is there:

```vue
<!-- Toolbar.vue -->
<script setup lang="ts">
import { useChart, useChartState } from '@pairlens/fast-financial-charts-vue'

const chart = useChart()
const state = useChartState()
</script>

<template>
  <button
    :aria-pressed="state.activeTool === 'line'"
    @click="chart.setOptions({ activeTool: 'line' })"
  >
    Trend line
  </button>
</template>
```

```vue
<FastFinancialChart v-bind="options">
  <Toolbar />

  <template #hud="{ hoveredBar }">
    <p v-if="hoveredBar">{{ hoveredBar.close }}</p>
  </template>

  <template #context-menu="{ at, close }">
    <Menu :bar="at.nearestBar" @close="close" />
  </template>
</FastFinancialChart>
```

| Function | Answers |
| --- | --- |
| `useChart()` | The `Chart` |
| `useChartState(chart?)` | A ref with what the chart shows: window, indicators, drawings, tool, undo |
| `useChartHud(chart?)` | A ref with the candle, drawing or custom bar under the pointer |

Call them in `setup`, like `inject`. Outside the chart, pass the chart of the template ref. A `computed` of one part of the state keeps still while somebody scrolls.

## Nuxt and server rendering

The component renders an empty box of the right size on the server. The chart is made when the page is in the browser. Nothing has to be wrapped in `<ClientOnly>`.

## Depth chart

```vue
<script setup lang="ts">
import { DepthChart } from '@pairlens/fast-financial-charts-vue'
</script>

<template>
  <DepthChart style="height: 240px" :data="{ bids, asks }" />
</template>
```
